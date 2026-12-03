import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { type ComponentProps, useRef, useState } from 'react';
import { Image, type ImageSourcePropType, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BackIcon from '../components/icons/BackIcon';
import { describeNotificationError, NotificationSetupError } from '../services/notificationErrors';
import { notificationUnavailableReason, sendTestNotification, supportsFcmNotifications } from '../services/notifications';
import type { RootStackScreenProps } from '../types/navigation';

type TeamLink = {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  url: string;
  /** Texto exibido abaixo dos botões (ex.: o e-mail), para poder ser copiado. */
  detail?: string;
};

type TeamMember = {
  name: string;
  initials: string;
  photo: ImageSourcePropType;
  /** Linha abaixo do nome (ex.: @ do GitHub). */
  handle?: string;
  /** Apresentação curta, exibida abaixo do cabeçalho do card. */
  bio?: string;
  links: TeamLink[];
};

const githubMember = (
  name: string,
  github: string,
  initials: string,
  contact: TeamLink,
): TeamMember => ({
  name,
  initials,
  photo: { uri: `https://github.com/${github}.png?size=160` },
  handle: `@${github}`,
  links: [{ label: 'GitHub', icon: 'logo-github', url: `https://github.com/${github}` }, contact],
});

const DEVELOPERS: TeamMember[] = [
  githubMember('Gabriel Felix', 'gabfelix', 'GF', {
    label: 'E-mail', icon: 'mail-outline', url: 'mailto:madmanfelix@gmail.com', detail: 'madmanfelix@gmail.com',
  }),
  githubMember('Vitor Lemos', 'vitorino99', 'VL', {
    label: 'LinkedIn', icon: 'logo-linkedin', url: 'https://www.linkedin.com/in/vitor-lemos-339374182/',
  }),
  githubMember('Rodrigo Torreão', 'RodrigoTorreao', 'RT', {
    label: 'LinkedIn', icon: 'logo-linkedin', url: 'https://www.linkedin.com/in/rodrigotorreao/',
  }),
];

const DESIGNERS: TeamMember[] = [
  {
    name: 'Fernanda de Souza Gomes',
    initials: 'FG',
    photo: require('../assets/team/fernanda.jpg'),
    bio: 'Aluna do curso de Design, Programação Visual, na Universidade de Brasília, com interesses nas áreas de UX/UI, acessibilidade e tecnologia em geral.',
    links: [{ label: 'LinkedIn', icon: 'logo-linkedin', url: 'https://www.linkedin.com/in/fernandagomeszx/' }],
  },
  {
    name: 'Júlia Galvão Veiga Barros',
    initials: 'JB',
    photo: require('../assets/team/julia.jpg'),
    bio: 'Aluna do curso de Design, Programação Visual, na Universidade de Brasília. Atua na área de dados e se interessa por UX/UI e inteligência artificial.',
    links: [{ label: 'LinkedIn', icon: 'logo-linkedin', url: 'https://www.linkedin.com/in/juliagalvaovb/' }],
  },
  {
    name: 'Len Matos Nogueira',
    initials: 'LN',
    photo: require('../assets/team/len.jpg'),
    handle: '@len_noyer',
    bio: 'Aluna do curso de Design, Programação Visual, na Universidade de Brasília. Atua na construção de identidades visuais e diagramação, e tem o Design de Moda como foco produtivo.',
    links: [{ label: 'Instagram', icon: 'logo-instagram', url: 'https://www.instagram.com/len_noyer/' }],
  },
];

const TEAM_SECTIONS = [
  { title: 'Desenvolvedores', members: DEVELOPERS },
  { title: 'Design', members: DESIGNERS },
];

function MemberAvatar({ photo, initials, name }: TeamMember) {
  const [failed, setFailed] = useState(false);

  return (
    <View style={styles.avatar}>
      <Text style={styles.initials}>{initials}</Text>
      {!failed && (
        <Image
          source={photo}
          style={styles.avatarImage}
          accessibilityLabel={`Foto de ${name}`}
          onError={() => setFailed(true)}
        />
      )}
    </View>
  );
}

export default function AboutScreen({ navigation }: RootStackScreenProps<'About'>) {
  const insets = useSafeAreaInsets();
  const [linkError, setLinkError] = useState('');
  const [testingNotification, setTestingNotification] = useState(false);
  const notificationInFlight = useRef(false);
  const [notificationFeedback, setNotificationFeedback] = useState('');
  const [notificationDenied, setNotificationDenied] = useState(false);

  const testNotification = async () => {
    if (notificationInFlight.current || !supportsFcmNotifications) return;
    notificationInFlight.current = true;
    setTestingNotification(true);
    setNotificationFeedback('');
    setNotificationDenied(false);

    try {
      await sendTestNotification();
      setNotificationFeedback('O FCM aceitou o envio do teste. Confira as notificações do aparelho.');
    } catch (error) {
      setNotificationDenied(error instanceof NotificationSetupError && error.code === 'permission-denied');
      setNotificationFeedback(describeNotificationError(error));
    } finally {
      notificationInFlight.current = false;
      setTestingNotification(false);
    }
  };

  const openNotificationSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      setNotificationFeedback('Abra as configurações do aparelho e permita as notificações para este aplicativo.');
    }
  };

  const openLink = async (url: string) => {
    setLinkError('');
    try {
      await Linking.openURL(url);
    } catch {
      setLinkError('Não foi possível abrir o link. Verifique se há um navegador ou aplicativo de e-mail disponível e tente novamente.');
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => navigation.goBack()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Voltar ao perfil"
          >
            <BackIcon />
          </Pressable>
          <Text style={styles.headerTitle} accessibilityRole="header">Sobre o aplicativo</Text>
        </View>
        <Text style={styles.appName}>mapeei</Text>
        <Text style={styles.subtitle}>Conheça quem está construindo este projeto.</Text>
      </View>

      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}>
        <View style={styles.notice}>
          <View style={styles.noticeHeading}>
            <Ionicons name="flask-outline" size={22} color="#832D51" />
            <Text style={styles.noticeTitle} accessibilityRole="header">Versão de teste</Text>
          </View>
          <Text style={styles.body}>
            Este aplicativo está em fase de testes e pode apresentar erros, interrupções e alterações de funcionalidades. Os dados podem ser alterados ou perdidos durante os testes.
          </Text>
          <Text style={styles.body}>
            O aplicativo é fornecido “como está”, sem qualquer tipo de garantia, expressa ou implícita, incluindo garantias de funcionamento, disponibilidade, precisão das informações ou adequação a uma finalidade específica. O uso é por sua conta e risco, observados os direitos previstos na legislação aplicável.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.noticeHeading}>
            <Ionicons name="notifications-outline" size={22} color="#832D51" />
            <Text style={styles.noticeTitle} accessibilityRole="header">Notificação de teste</Text>
          </View>
          <Text style={styles.body}>
            Toque no botão para receber uma notificação de teste enviada pelo servidor.
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.link,
              (pressed || testingNotification || !supportsFcmNotifications) && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityState={{ disabled: testingNotification || !supportsFcmNotifications, busy: testingNotification }}
            disabled={testingNotification || !supportsFcmNotifications}
            onPress={() => void testNotification()}
          >
            <Text style={styles.linkText}>
              {testingNotification ? 'Enviando…' : 'Testar notificação'}
            </Text>
          </Pressable>
          {!supportsFcmNotifications && (
            <Text style={styles.body}>{notificationUnavailableReason}</Text>
          )}
          {notificationFeedback ? (
            <Text style={styles.body} accessibilityLiveRegion="polite">{notificationFeedback}</Text>
          ) : null}
          {notificationDenied && (
            <Pressable
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
              accessibilityRole="button"
              onPress={() => void openNotificationSettings()}
            >
              <Text style={styles.linkText}>Abrir configurações</Text>
            </Pressable>
          )}
        </View>

        {TEAM_SECTIONS.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle} accessibilityRole="header">{section.title}</Text>
            {section.members.map((member) => (
              <View key={member.name} style={styles.card}>
                <View style={styles.developerHeading}>
                  <MemberAvatar {...member} />
                  <View style={styles.developerInfo}>
                    <Text style={styles.name}>{member.name}</Text>
                    {member.handle ? <Text style={styles.handle}>{member.handle}</Text> : null}
                  </View>
                </View>
                {member.bio ? <Text style={styles.body}>{member.bio}</Text> : null}
                <View style={styles.links}>
                  {member.links.map((link) => (
                    <Pressable
                      key={link.label}
                      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
                      accessibilityRole="link"
                      accessibilityLabel={`${link.label} de ${member.name}`}
                      onPress={() => void openLink(link.url)}
                    >
                      <Ionicons name={link.icon} size={18} color="#832D51" />
                      <Text style={styles.linkText}>{link.label}</Text>
                    </Pressable>
                  ))}
                </View>
                {member.links.map((link) => link.detail ? (
                  <Text key={link.label} selectable style={styles.contactDetail}>{link.detail}</Text>
                ) : null)}
              </View>
            ))}
          </View>
        ))}
        {linkError ? <Text style={styles.error} accessibilityRole="alert">{linkError}</Text> : null}
      </ScrollView>
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FEF8F8' },
  header: {
    backgroundColor: '#E86E97', paddingHorizontal: 20, paddingBottom: 28,
    borderBottomLeftRadius: 40, borderBottomRightRadius: 24,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, fontFamily: 'Inter_700Bold', fontSize: 20, color: '#FFFFFF' },
  appName: { marginTop: 20, fontFamily: 'Inter_700Bold', fontSize: 32, color: '#FFFFFF' },
  subtitle: { marginTop: 8, fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21, color: '#FFFFFF' },
  content: { padding: 20, gap: 16, width: '100%', maxWidth: 680, alignSelf: 'center' },
  notice: { padding: 20, gap: 12, backgroundColor: '#FBE7EE', borderRadius: 18, borderWidth: 1, borderColor: '#EEC5D4' },
  noticeHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  noticeTitle: { flex: 1, fontFamily: 'Inter_700Bold', fontSize: 16, color: '#832D51' },
  body: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 22, color: '#513440' },
  section: { gap: 16 },
  sectionTitle: { marginTop: 8, fontFamily: 'Inter_700Bold', fontSize: 20, color: '#1A1A1A' },
  card: { padding: 20, gap: 16, borderRadius: 18, borderWidth: 1, borderColor: '#EEEEEE', backgroundColor: '#FFFFFF' },
  developerHeading: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  developerInfo: { flex: 1, gap: 4 },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#FBE7EE', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  avatarImage: { ...StyleSheet.absoluteFillObject, width: 64, height: 64 },
  initials: { fontFamily: 'Inter_700Bold', fontSize: 22, color: '#832D51' },
  name: { fontFamily: 'Inter_700Bold', fontSize: 17, color: '#1A1A1A' },
  handle: { fontFamily: 'Inter_400Regular', fontSize: 13, color: '#696969' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 24, backgroundColor: '#FBE7EE' },
  linkText: { fontFamily: 'Inter_500Medium', fontSize: 14, color: '#832D51' },
  pressed: { opacity: 0.65 },
  contactDetail: { fontFamily: 'Inter_400Regular', fontSize: 13, color: '#696969' },
  error: { fontFamily: 'Inter_400Regular', fontSize: 14, lineHeight: 21, color: '#BA1A1A' },
});
