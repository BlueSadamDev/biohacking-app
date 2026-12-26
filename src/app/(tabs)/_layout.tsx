// Barre de navigation : 72 px, 5 onglets (Aujourd'hui, Tendances, Sport, Programme, Coach).

import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoachIcon, MountainIcon, SportIcon, TodayIcon, TrendsIcon } from '@/components/Icons';
import { colors, fonts } from '@/components/theme';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: colors.surfaceAlt,
          height: 72 + insets.bottom,
          paddingTop: 8,
        },
        tabBarLabelStyle: { fontFamily: fonts.body500, fontSize: 11 },
        // Libellés à taille fixe : avec la police agrandie du téléphone, ils étaient coupés (« Aujourd'… »).
        tabBarAllowFontScaling: false,
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Aujourd’hui', tabBarIcon: ({ color }) => <TodayIcon color={color} /> }}
      />
      <Tabs.Screen
        name="tendances"
        options={{ title: 'Tendances', tabBarIcon: ({ color }) => <TrendsIcon color={color} /> }}
      />
      <Tabs.Screen
        name="sport"
        options={{ title: 'Sport', tabBarIcon: ({ color }) => <SportIcon color={color} /> }}
      />
      <Tabs.Screen
        name="programme"
        options={{ title: 'Programme', tabBarIcon: ({ color }) => <MountainIcon color={color} /> }}
      />
      <Tabs.Screen
        name="coach"
        // Barre d'onglets masquée pendant la saisie : le champ de question reste visible au-dessus du clavier.
        options={{ title: 'Coach', tabBarHideOnKeyboard: true, tabBarIcon: ({ color }) => <CoachIcon color={color} /> }}
      />
    </Tabs>
  );
}
