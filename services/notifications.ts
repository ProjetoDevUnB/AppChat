import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { doc, getDoc } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Platform } from 'react-native';

import { app, auth, db } from '../firebase';
import { USERS_COLLECTION } from '../types/user';
import { withTimeout } from '../utils/withTimeout';
import { NotificationSetupError } from './notificationErrors';

export const DEFAULT_CHANNEL_ID = 'default';
export const TEST_CHANNEL_ID = 'test-notifications';
const DEVICE_TOKEN_STORAGE_KEY = '@appchat:fcm_device_token';

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
export const supportsFcmNotifications = Platform.OS === 'android' && !isExpoGo;
export const notificationUnavailableReason = Platform.OS === 'android'
  ? 'Instale uma build própria do app para testar. Notificações remotas não estão disponíveis no Expo Go.'
  : 'O teste de notificações está disponível na build Android do app. O suporte ao iOS ainda não está configurado.';

const functionsSouthAmerica = getFunctions(app, 'southamerica-east1');

const sendFcmTest = httpsCallable<{ token: string; platform: 'android' }, { messageId: string }>(
  functionsSouthAmerica,
  'sendFcmTestNotification',
  { timeout: 30000 },
);

const registerDeviceTokenCallable = httpsCallable<{ token: string; platform: 'android' }, { success: boolean }>(
  functionsSouthAmerica,
  'registerDeviceTokenV1',
  { timeout: 15000 },
);

const unregisterDeviceTokenCallable = httpsCallable<{ token: string }, { success: boolean }>(
  functionsSouthAmerica,
  'unregisterDeviceToken',
  { timeout: 15000 },
);

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Prepara os canais do Android inclusive para notificações recebidas com o app em segundo plano. */
export async function initializeNotifications(): Promise<void> {
  if (supportsFcmNotifications) {
    await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, {
      name: 'Geral',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync(TEST_CHANNEL_ID, {
      name: 'Notificações de teste',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
  }
}

/**
 * Envia o token ao backend, que é o único que pode gravar `fcmTokens` (veja as regras do Firestore).
 * Não chama `getDevicePushTokenAsync`: isso dispara o listener de token e geraria um loop.
 */
async function registerTokenWithBackend(token: string): Promise<boolean> {
  if (!auth.currentUser) return false;

  try {
    await registerDeviceTokenCallable({ token, platform: 'android' });
  } catch (callableError) {
    console.warn('[notifications] falha ao registrar token na Cloud Function:', callableError);
    return false;
  }

  // Salva localmente para possibilitar desregistro futuro no logout
  try {
    await AsyncStorage.setItem(DEVICE_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignora erro de cache local
  }
  return true;
}

/** Pede permissão e obtém o token nativo FCM deste aparelho. */
async function getAndroidDevicePushToken(): Promise<string | null> {
  await initializeNotifications();

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) return null;

  const tokenObj = await withTimeout(Notifications.getDevicePushTokenAsync(), 20000);
  if (tokenObj.type !== 'android' || typeof tokenObj.data !== 'string' || !tokenObj.data) {
    return null;
  }
  return tokenObj.data;
}

/**
 * Obtém o token nativo FCM deste dispositivo e o registra no perfil do usuário autenticado
 * pela Cloud Function `registerDeviceTokenV1`.
 */
export async function registerCurrentDevicePushToken(): Promise<string | null> {
  if (!supportsFcmNotifications || !auth.currentUser) return null;

  try {
    const token = await getAndroidDevicePushToken();
    if (!token) return null;
    return (await registerTokenWithBackend(token)) ? token : null;
  } catch (error) {
    console.warn('[notifications] erro ao obter token push do dispositivo:', error);
    return null;
  }
}

/**
 * Remove o token do aparelho atual do usuário autenticado (ao fazer logout, por exemplo).
 */
export async function unregisterCurrentDevicePushToken(): Promise<void> {
  if (!supportsFcmNotifications) return;

  let token: string | null = null;
  try {
    token = await AsyncStorage.getItem(DEVICE_TOKEN_STORAGE_KEY);
  } catch {
    // Ignora erro de leitura local
  }

  if (!token) return;

  if (auth.currentUser) {
    try {
      await unregisterDeviceTokenCallable({ token });
    } catch (callableError) {
      console.warn('[notifications] falha ao remover token na Cloud Function:', callableError);
    }
  }

  try {
    await AsyncStorage.removeItem(DEVICE_TOKEN_STORAGE_KEY);
  } catch {
    // Ignora
  }
}

/**
 * Busca a lista de tokens registrados para todos os aparelhos de um usuário no Firestore.
 */
export async function getUserPushTokens(userId: string): Promise<string[]> {
  try {
    const snapshot = await withTimeout(
      getDoc(doc(db, USERS_COLLECTION, userId)),
      10000,
    );
    if (!snapshot.exists()) return [];
    const data = snapshot.data();
    if (Array.isArray(data.fcmTokens)) {
      return data.fcmTokens.filter((t: unknown) => typeof t === 'string' && t.trim().length > 0);
    }
    if (data.fcmTokens && typeof data.fcmTokens === 'object') {
      return Object.keys(data.fcmTokens);
    }
    return [];
  } catch (error) {
    console.warn('[notifications] falha ao buscar tokens do usuário:', userId, error);
    return [];
  }
}

/**
 * Observador para rotação automática do token FCM pelo sistema operacional.
 * Usa o token recebido no evento: chamar `getDevicePushTokenAsync` aqui dispararia o próprio
 * listener de novo e criaria um loop infinito (aviso da documentação do expo-notifications).
 */
export function setupPushTokenRefreshListener(): Notifications.Subscription | null {
  if (!supportsFcmNotifications) return null;

  return Notifications.addPushTokenListener((tokenObj) => {
    if (tokenObj.type === 'android' && typeof tokenObj.data === 'string' && tokenObj.data) {
      void registerTokenWithBackend(tokenObj.data);
    }
  });
}

/** Usa o token nativo FCM e uma callable autenticada, registrando também o token. */
export async function sendTestNotification(): Promise<void> {
  if (!supportsFcmNotifications) {
    throw new NotificationSetupError('unsupported', notificationUnavailableReason);
  }
  if (!auth.currentUser) {
    throw new NotificationSetupError('signed-out', 'Entre na sua conta para testar as notificações.');
  }

  // No Android 13+, o canal precisa existir antes da solicitação de permissão.
  await initializeNotifications();

  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }

  if (!permission.granted) {
    throw new NotificationSetupError(
      'permission-denied',
      'Permita as notificações nas configurações do aparelho e tente novamente.',
    );
  }

  const token = await withTimeout(Notifications.getDevicePushTokenAsync(), 20000);
  if (token.type !== 'android' || typeof token.data !== 'string' || !token.data) {
    throw new NotificationSetupError('invalid-token', 'Não foi possível obter o token FCM deste aparelho.');
  }

  // Garante que o token está registrado para receber as notificações de chat e fórum.
  await registerTokenWithBackend(token.data);

  await sendFcmTest({ token: token.data, platform: 'android' });
}

/**
 * Chama `onTap` com os dados da notificação que o usuário tocou: tanto a que abriu o app
 * (app fechado) quanto as tocadas com o app aberto ou em segundo plano.
 */
export function subscribeToNotificationTaps(
  onTap: (data: Record<string, unknown> | undefined) => void,
): () => void {
  if (!supportsFcmNotifications) return () => {};

  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    // Evita reabrir a mesma tela quando o app remonta.
    Notifications.clearLastNotificationResponse();
    onTap(response.notification.request.content.data);
  };

  handle(Notifications.getLastNotificationResponse());
  const subscription = Notifications.addNotificationResponseReceivedListener(handle);
  return () => subscription.remove();
}
