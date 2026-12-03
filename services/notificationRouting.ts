import type { NavigationContainerRefWithCurrent } from '@react-navigation/native';

import type { RootStackParamList } from '../types/navigation';
import { getPost } from './forum';

/** Dados enviados pelas Cloud Functions no campo `data` de cada notificação (veja functions/index.js). */
export type NotificationData = Record<string, unknown> | undefined | null;

/**
 * Abre a tela relacionada à notificação tocada:
 * - `chat`: conversa com quem enviou a mensagem;
 * - `forum-comment` / `forum-like`: o post comentado ou curtido.
 * Outros tipos (como `fcm-test`) são ignorados.
 */
export async function openNotificationTarget(
  navigation: NavigationContainerRefWithCurrent<RootStackParamList>,
  data: NotificationData,
): Promise<void> {
  if (!data || !navigation.isReady()) return;

  const type = data.type;

  if (type === 'chat' && typeof data.senderId === 'string' && data.senderId) {
    navigation.navigate('Chat', { userId: data.senderId });
    return;
  }

  if ((type === 'forum-comment' || type === 'forum-like')
      && typeof data.postId === 'string' && data.postId) {
    // A notificação não leva o tópico; a rota exige `topicId`, então buscamos o post.
    const post = await getPost(data.postId);
    if (!post) return;
    navigation.navigate('PostDetail', { postId: post.id, topicId: post.topic });
  }
}
