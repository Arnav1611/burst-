import { createContext, useContext } from 'react';
import { Platform, type TextStyle, type ViewStyle } from 'react-native';

/** Colours sampled from the table design. */
export const colors = {
  ink: '#262422',
  inkSoft: '#55504a',
  light: '#f7f4ee',
  red: '#c4212b',
  wood: '#704c34',
  burgundy: '#6a1c2d',
  glass: 'rgba(243,236,230,0.78)',
  glassSoft: 'rgba(222,231,224,0.62)',
  panel: 'rgba(245,240,233,0.95)',
  edge: 'rgba(255,255,255,0.6)',
  prompt: 'rgba(190,208,197,0.32)',
};

export const font = {
  medium: { fontFamily: 'Barlow_500Medium' },
  semibold: { fontFamily: 'Barlow_600SemiBold' },
  bold: { fontFamily: 'Barlow_700Bold' },
} satisfies Record<string, TextStyle>;

export const shadow: ViewStyle = { boxShadow: '0px 3px 8px rgba(20,25,20,0.28)' };
/** The browser cannot run animations on the native thread. */
export const nativeDriver = Platform.OS !== 'web';

/** The table's size on screen, and `u`: one point on a 390 point wide phone, scaled to this one. */
export interface Stage {
  w: number;
  h: number;
  u: number;
  top: number;
  bottom: number;
  reduceMotion: boolean;
}
export const StageContext = createContext<Stage>({ w: 390, h: 844, u: 1, top: 0, bottom: 0, reduceMotion: false });
export const useStage = () => useContext(StageContext);
