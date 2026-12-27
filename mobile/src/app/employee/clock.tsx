import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Linking, Platform, View } from 'react-native';
import { api, message } from '../../lib/api';
import { setReminders } from '../../lib/reminders';
import { Button, Card, ErrorText, Icon, Screen, T, useToast } from '../../ui/kit';
import { C } from '../../ui/theme';

interface Place { lat: number; lng: number; accuracy: number | null; address: string | null; mocked: boolean }

async function locate(): Promise<Place> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Location is turned off for this app. Allow it in Settings, then try again.');
  let timer: ReturnType<typeof setTimeout>;
  const position = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Your location could not be found. Turn on GPS or move near a window.')), 25_000); }),
  ]).finally(() => clearTimeout(timer));
  const { latitude, longitude, accuracy } = position.coords;
  let address: string | null = null;
  if (Platform.OS !== 'web') {
    // The address is a convenience; the coordinates are what counts.
    const [found] = await Location.reverseGeocodeAsync({ latitude, longitude }).catch(() => []);
    address = found ? [...new Set([found.name, found.street, found.district, found.city, found.postalCode].filter(Boolean))].join(', ').slice(0, 300) || null : null;
  }
  return { lat: latitude, lng: longitude, accuracy, address, mocked: position.mocked ?? false };
}

export default function Clock() {
  const action = useLocalSearchParams<{ action: string }>().action === 'out' ? 'out' : 'in';
  const title = action === 'in' ? 'Clock in' : 'Clock out';
  const router = useRouter();
  const toast = useToast();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const findPlace = useCallback(async () => {
    setPlaceError(null);
    try { setPlace(await locate()); } catch (e) { setPlaceError(message(e)); }
  }, []);
  useEffect(() => {
    // One permission dialog at a time: camera first, then location.
    void (async () => { await requestPermission(); await findPlace(); })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const capture = async () => {
    setError(null);
    try {
      const shot = await camera.current!.takePictureAsync({ quality: 0.7 });
      const image = await ImageManipulator.manipulate(shot.uri).resize({ width: 720 }).renderAsync();
      const { base64 } = await image.saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
      setPhoto(base64!.replace(/^data:image\/\w+;base64,/, ''));
    } catch { setError('The photo could not be taken. Please try again.'); }
  };
  const submit = async () => {
    setError(null);
    try {
      const { reminders } = await api<{ reminders: string[] }>('POST', '/attendance/clock', { action, photo, ...place });
      void setReminders(reminders).catch(() => {});
      if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast(action === 'in' ? 'Clocked in' : 'Clocked out');
      if (router.canGoBack()) router.back(); else router.replace('/employee');
    } catch (e) { setError(message(e)); }
  };

  const footer = photo
    ? <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Retake" kind="soft" onPress={() => { setCameraReady(false); setPhoto(null); }} style={{ flex: 1 }} />
        <Button title={title} kind="blue" disabled={!place} onPress={submit} style={{ flex: 2 }} />
      </View>
    : <Button title="Take photo" icon="camera" disabled={!cameraReady} onPress={capture} />;

  return (
    <Screen back title={title} subtitle="Your photo and location are saved with the time." footer={footer}>
      <View style={{ width: '100%', maxWidth: 400, alignSelf: 'center', aspectRatio: 3 / 4, borderRadius: 28, overflow: 'hidden', backgroundColor: C.ink }}>
        {photo ? <Image source={{ uri: `data:image/jpeg;base64,${photo}` }} style={{ flex: 1 }} accessibilityLabel="Your photo" />
          : permission?.granted ? <CameraView ref={camera} facing="front" mirror style={{ flex: 1 }} onCameraReady={() => setCameraReady(true)} onMountError={() => setError('The camera could not be started.')} />
          : permission && (
            <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
              <T color="#fff" style={{ textAlign: 'center' }}>Allow the camera to {title.toLowerCase()}.</T>
              <Button title="Allow camera" kind="blue" onPress={() => (permission.canAskAgain || Platform.OS === 'web' ? requestPermission() : Linking.openSettings())} />
            </View>
          )}
      </View>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Icon name={place ? 'location' : 'location-outline'} color={place ? C.green : C.sub} />
        <View style={{ flex: 1 }}>
          <T v="strong">{place ? place.address ?? `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}` : placeError ?? 'Finding your location…'}</T>
          {place?.accuracy != null && <T v="small">Accurate to {Math.round(place.accuracy)} m</T>}
        </View>
      </Card>
      {placeError && <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Try again" kind="soft" onPress={findPlace} style={{ flex: 1 }} />
        {Platform.OS !== 'web' && <Button title="Open Settings" kind="soft" onPress={() => Linking.openSettings()} style={{ flex: 1 }} />}
      </View>}
      <ErrorText>{error}</ErrorText>
    </Screen>
  );
}
