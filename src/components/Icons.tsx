// Icônes en trait fin (2 px), dessinées à la main (pas de bibliothèque d'icônes).

import type { ColorValue } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { colors } from './theme';

type IconProps = { color?: ColorValue; size?: number };

function Icon({ color = colors.text, size = 24, children }: IconProps & { children: React.ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round">
      {children}
    </Svg>
  );
}

/** Onglet « Aujourd'hui » : soleil levant. */
export function TodayIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5 17a7 7 0 0 1 14 0" />
      <Line x1="3" y1="20" x2="21" y2="20" />
      <Line x1="12" y1="4" x2="12" y2="7" />
      <Line x1="4.9" y1="8.9" x2="7" y2="11" />
      <Line x1="19.1" y1="8.9" x2="17" y2="11" />
    </Icon>
  );
}

/** Réglages (bouton de l’accueil) : curseurs. */
export function SettingsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Line x1="4" y1="7" x2="20" y2="7" />
      <Line x1="4" y1="17" x2="20" y2="17" />
      <Circle cx="9" cy="7" r="2.5" fill={colors.bg} />
      <Circle cx="15" cy="17" r="2.5" fill={colors.bg} />
    </Icon>
  );
}

/** Onglet « Tendances » : courbe montante sur un axe. */
export function TrendsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M4 4v16h16" />
      <Path d="M7 15l4-4 3 3 5-6" />
    </Icon>
  );
}

/** Onglet « Sport » : haltère. */
export function SportIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Line x1="8" y1="12" x2="16" y2="12" />
      <Path d="M6 8v8M8 7v10M18 8v8M16 7v10" />
      <Line x1="3" y1="12" x2="6" y2="12" />
      <Line x1="18" y1="12" x2="21" y2="12" />
    </Icon>
  );
}

/** Retour. */
export function BackIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M15 18l-6-6 6-6" />
    </Icon>
  );
}

/** Diagnostic : tracé d'activité. */
export function PulseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M3 12h4l3-7 4 14 3-7h4" />
    </Icon>
  );
}

/** Signaler une période (lot 5a) : drapeau. */
export function FlagIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Line x1="5" y1="21" x2="5" y2="4" />
      <Path d="M5 4h11l-2 4 2 4H5" />
    </Icon>
  );
}

/** Réglages > Mes cibles. */
export function TargetIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Circle cx="12" cy="12" r="8" />
      <Circle cx="12" cy="12" r="3" />
    </Icon>
  );
}

/** Réglages > Mon profil : cœur. */
export function ProfileIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z" />
    </Icon>
  );
}

/** Réglages > Mes données : base empilée. */
export function DataIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5 6c0-4 14-4 14 0v12c0 4-14 4-14 0zM5 6c0 4 14 4 14 0M5 12c0 4 14 4 14 0" />
    </Icon>
  );
}

/** Coach : historique (flèche circulaire et aiguilles). */
export function HistoryIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M4 12a8 8 0 1 0 3-6.2L4 8M4 4v4h4M12 8v5l3 2" />
    </Icon>
  );
}

/** Alertes : cloche. */
export function BellIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9" />
      <Path d="M10.3 20a1.9 1.9 0 0 0 3.4 0" />
    </Icon>
  );
}

/** Onglet « Coach » (lot 4) : bulle de dialogue avec deux lignes. */
export function CoachIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M4 5h16v11H9l-5 4z" />
      <Line x1="8" y1="9" x2="16" y2="9" />
      <Line x1="8" y1="12.5" x2="13" y2="12.5" />
    </Icon>
  );
}

/** Coach (lot 4) : flèche « Envoyer ». */
export function SendIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Line x1="12" y1="19" x2="12" y2="5" />
      <Path d="M6 11l6-6 6 6" />
    </Icon>
  );
}

/** Coach (lot 4) : carré « Arrêter ». */
export function StopIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M7 7h10v10H7z" />
    </Icon>
  );
}

/** Coach (lot 4) : cadenas, « tout reste sur ton téléphone ». */
export function LockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6 11h12v9H6z" />
      <Path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
    </Icon>
  );
}

/** Chevron vers la droite. */
export function ChevronIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M9 6l6 6-6 6" />
    </Icon>
  );
}

/** Heure de coucher : croissant de lune. */
export function MoonIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5" />
    </Icon>
  );
}

/** Expérience : fiole. */
export function FlaskIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M10 3v6l-5.5 9a2 2 0 0 0 1.7 3h11.6a2 2 0 0 0 1.7-3L14 9V3" />
      <Line x1="8.5" y1="3" x2="15.5" y2="3" />
      <Line x1="7.5" y1="15" x2="16.5" y2="15" />
    </Icon>
  );
}

/** Repas : fourchette et couteau. */
export function MealIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5 3v5a3 3 0 0 0 6 0V3M8 3v18" />
      <Path d="M17 21V3c-2.5 1.5-3 5-3 10h3" />
    </Icon>
  );
}

/** Journal : page et crayon. */
export function JournalIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M6 3h12v18H6z" />
      <Line x1="9" y1="8" x2="15" y2="8" />
      <Line x1="9" y1="12" x2="15" y2="12" />
    </Icon>
  );
}

/** Onglet « Programme » : montagne. */
export function MountainIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M3 20l6-11 4 6 2-3 6 8z" />
    </Icon>
  );
}

/** Fait. */
export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <Path d="M5 12.5l4.5 4.5L19 7.5" />
    </Icon>
  );
}
