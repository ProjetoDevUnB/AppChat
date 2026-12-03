# ADR 0001 — Não exigir App Check nas Cloud Functions callables (por enquanto)

- **Status:** Aceito
- **Data:** 2026-12-03
- **Contexto da tarefa:** SCRUM-25 — notificações FCM

## Contexto

As notificações de chat e fórum são enviadas por gatilhos do Firestore
(`onChatMessageCreated`, `onForumCommentCreated`, `onForumPostUpdated`). Eles
leem o campo `users/{uid}.fcmTokens` do destinatário e enviam pelo FCM.

As regras do Firestore impedem que o app grave `fcmTokens` diretamente. O único
caminho para registrar o token de um aparelho é a callable
`registerDeviceTokenV1`.

Em 24/11/2026 foi feito deploy de uma `registerDeviceTokenV1` que exigia
**App Check**. O app não tem App Check configurado, então toda chamada passou a
receber `401`. O log da callable mostrava `auth: "VALID"` e `app: "MISSING"`.
Resultado:

- nenhum usuário tinha `fcmTokens` salvo;
- os gatilhos rodavam com sucesso (HTTP 200), mas `sendToUserTokens` saía em
  silêncio com `no-tokens`;
- nenhuma notificação chegava, e nenhum erro aparecia nos logs.

O código desse deploy não estava em nenhuma branch do repositório.

## Decisão

As callables (`sendFcmTestNotification`, `registerDeviceTokenV1` e
`unregisterDeviceToken`) **não exigem App Check**. Isso fica explícito com
`enforceAppCheck: false` em `functions/index.js`. Elas continuam exigindo um
usuário autenticado no Firebase Auth.

O nome `registerDeviceTokenV1` foi mantido no backend e no app, porque é o
nome que os builds já instalados chamam.

## Alternativa considerada: configurar o App Check

Configurar o App Check com Play Integrity exigiria:

- registrar o app Android no App Check e cadastrar o SHA-256 do certificado do
  EAS (e o da Play App Signing, se o app for para a Play Store);
- adicionar o App Check no app. O SDK JS `firebase` não dá suporte ao Play
  Integrity, então provavelmente seria preciso usar
  `@react-native-firebase/app-check`;
- gerar um build novo, porque os builds atuais nunca funcionariam;
- cadastrar debug tokens para cada pessoa que testa com build de
  desenvolvimento ou emulador.

O custo é alto para um projeto de estudo, e nenhum outro recurso do projeto
(Firestore, Storage, Auth) usa App Check hoje.

## Consequências

**Positivas**

- Os builds já instalados voltam a registrar o token depois do deploy, sem
  precisar de um build novo.
- Ninguém precisa de debug tokens para testar.

**Negativas / riscos aceitos**

- Qualquer pessoa com uma conta válida e a config pública do Firebase consegue
  chamar as callables fora do app.
- O alcance é limitado: as callables só alteram o documento do próprio usuário
  autenticado (`users/{request.auth.uid}`). O pior caso é alguém encher o
  próprio `fcmTokens` de tokens falsos, e esses tokens são removidos no primeiro
  envio, quando o FCM responde `registration-token-not-registered` ou
  `invalid-registration-token`.
- `sendFcmTestNotification` continua limitada a uma chamada a cada 30 s por
  usuário e só envia conteúdo fixo.

## Quando rever esta decisão

Rever esta decisão antes de publicar o app para usuários reais ou na Play
Store. Nesse momento, configurar o App Check com Play Integrity e ativá-lo de
uma vez nas callables, no Firestore e no Storage.
