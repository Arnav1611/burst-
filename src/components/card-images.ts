import { Asset } from 'expo-asset';
import type { ImageSourcePropType } from 'react-native';
import type { HandShade } from '@/game/connection';

/* eslint-disable @typescript-eslint/no-require-imports */
export const CARD_BACK: ImageSourcePropType = require('@/assets/cards/back.webp');
export const SUIT_IMAGES: Record<string, ImageSourcePropType> = {
  H: require('@/assets/images/suit-H.png'),
  S: require('@/assets/images/suit-S.png'),
  D: require('@/assets/images/suit-D.png'),
  C: require('@/assets/images/suit-C.png'),
};
export const CARD_FACES: Record<string, ImageSourcePropType> = {
  H2: require('@/assets/cards/H2.webp'),
  H3: require('@/assets/cards/H3.webp'),
  H4: require('@/assets/cards/H4.webp'),
  H5: require('@/assets/cards/H5.webp'),
  H6: require('@/assets/cards/H6.webp'),
  H7: require('@/assets/cards/H7.webp'),
  H8: require('@/assets/cards/H8.webp'),
  H9: require('@/assets/cards/H9.webp'),
  H10: require('@/assets/cards/H10.webp'),
  H11: require('@/assets/cards/H11.webp'),
  H12: require('@/assets/cards/H12.webp'),
  H13: require('@/assets/cards/H13.webp'),
  H14: require('@/assets/cards/H14.webp'),
  S2: require('@/assets/cards/S2.webp'),
  S3: require('@/assets/cards/S3.webp'),
  S4: require('@/assets/cards/S4.webp'),
  S5: require('@/assets/cards/S5.webp'),
  S6: require('@/assets/cards/S6.webp'),
  S7: require('@/assets/cards/S7.webp'),
  S8: require('@/assets/cards/S8.webp'),
  S9: require('@/assets/cards/S9.webp'),
  S10: require('@/assets/cards/S10.webp'),
  S11: require('@/assets/cards/S11.webp'),
  S12: require('@/assets/cards/S12.webp'),
  S13: require('@/assets/cards/S13.webp'),
  S14: require('@/assets/cards/S14.webp'),
  D2: require('@/assets/cards/D2.webp'),
  D3: require('@/assets/cards/D3.webp'),
  D4: require('@/assets/cards/D4.webp'),
  D5: require('@/assets/cards/D5.webp'),
  D6: require('@/assets/cards/D6.webp'),
  D7: require('@/assets/cards/D7.webp'),
  D8: require('@/assets/cards/D8.webp'),
  D9: require('@/assets/cards/D9.webp'),
  D10: require('@/assets/cards/D10.webp'),
  D11: require('@/assets/cards/D11.webp'),
  D12: require('@/assets/cards/D12.webp'),
  D13: require('@/assets/cards/D13.webp'),
  D14: require('@/assets/cards/D14.webp'),
  C2: require('@/assets/cards/C2.webp'),
  C3: require('@/assets/cards/C3.webp'),
  C4: require('@/assets/cards/C4.webp'),
  C5: require('@/assets/cards/C5.webp'),
  C6: require('@/assets/cards/C6.webp'),
  C7: require('@/assets/cards/C7.webp'),
  C8: require('@/assets/cards/C8.webp'),
  C9: require('@/assets/cards/C9.webp'),
  C10: require('@/assets/cards/C10.webp'),
  C11: require('@/assets/cards/C11.webp'),
  C12: require('@/assets/cards/C12.webp'),
  C13: require('@/assets/cards/C13.webp'),
  C14: require('@/assets/cards/C14.webp'),
};

/** The hand in two layers: the back one goes behind the cards, the front one over them. */
export const HANDS: Record<HandShade, { back: ImageSourcePropType; front: ImageSourcePropType }> = {
  light: { back: require('@/assets/images/hand-light-back.webp'), front: require('@/assets/images/hand-light-front.webp') },
  medium: { back: require('@/assets/images/hand-medium-back.webp'), front: require('@/assets/images/hand-medium-front.webp') },
  dark: { back: require('@/assets/images/hand-dark-back.webp'), front: require('@/assets/images/hand-dark-front.webp') },
};

export type FanView = 'left' | 'center' | 'right';
/** Cards standing on the table, rendered in 3D. The position is the number of cards minus one. */
export const FANS: Record<FanView, ImageSourcePropType[]> = {
  left: [
    require('@/assets/fans/left-1.webp'),
    require('@/assets/fans/left-2.webp'),
    require('@/assets/fans/left-3.webp'),
    require('@/assets/fans/left-4.webp'),
    require('@/assets/fans/left-5.webp'),
    require('@/assets/fans/left-6.webp'),
    require('@/assets/fans/left-7.webp'),
    require('@/assets/fans/left-8.webp'),
    require('@/assets/fans/left-9.webp'),
    require('@/assets/fans/left-10.webp'),
    require('@/assets/fans/left-11.webp'),
    require('@/assets/fans/left-12.webp'),
    require('@/assets/fans/left-13.webp'),
  ],
  center: [
    require('@/assets/fans/center-1.webp'),
    require('@/assets/fans/center-2.webp'),
    require('@/assets/fans/center-3.webp'),
    require('@/assets/fans/center-4.webp'),
    require('@/assets/fans/center-5.webp'),
    require('@/assets/fans/center-6.webp'),
    require('@/assets/fans/center-7.webp'),
    require('@/assets/fans/center-8.webp'),
    require('@/assets/fans/center-9.webp'),
    require('@/assets/fans/center-10.webp'),
    require('@/assets/fans/center-11.webp'),
    require('@/assets/fans/center-12.webp'),
    require('@/assets/fans/center-13.webp'),
  ],
  right: [
    require('@/assets/fans/right-1.webp'),
    require('@/assets/fans/right-2.webp'),
    require('@/assets/fans/right-3.webp'),
    require('@/assets/fans/right-4.webp'),
    require('@/assets/fans/right-5.webp'),
    require('@/assets/fans/right-6.webp'),
    require('@/assets/fans/right-7.webp'),
    require('@/assets/fans/right-8.webp'),
    require('@/assets/fans/right-9.webp'),
    require('@/assets/fans/right-10.webp'),
    require('@/assets/fans/right-11.webp'),
    require('@/assets/fans/right-12.webp'),
    require('@/assets/fans/right-13.webp'),
  ],
};

/** Fetches every shade, so that changing it on the home screen shows at once. */
export function preloadHands() {
  Asset.loadAsync(Object.values(HANDS).flatMap((hand) => [hand.back, hand.front]) as number[]).catch(() => {});
}

let loading = false;
/** Fetches the pictures while people wait in the lobby, so that nothing pops in during the game. */
export function preloadPictures() {
  if (loading) return;
  loading = true;
  const all = [...Object.values(CARD_FACES), ...Object.values(FANS).flat(), require('@/assets/images/card-shadow.webp')];
  Asset.loadAsync(all as number[]).catch(() => (loading = false));
}
