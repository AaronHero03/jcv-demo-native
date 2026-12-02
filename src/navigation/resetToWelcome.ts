import { CommonActions, type NavigationProp, type ParamListBase } from '@react-navigation/native';
import { Alert, Platform } from 'react-native';

/** Regresa a la pantalla de Bienvenida desde cualquier nivel de navegación (sin historial). */
export function resetToWelcome(navigation: NavigationProp<ParamListBase>) {
  let root: NavigationProp<ParamListBase> = navigation;
  while (root.getParent()) root = root.getParent() as NavigationProp<ParamListBase>;
  root.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Welcome' }] }));
}

/** Confirmación con botón destructivo que también funciona en la versión web. */
export function confirmAction(title: string, message: string, confirmLabel: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Cancelar', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmLabel, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
