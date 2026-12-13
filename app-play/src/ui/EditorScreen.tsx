import { ScrollView, StyleSheet } from 'react-native';
import { AddSoundSources, type AddSoundAction } from './AddSoundSources';
import type { Theme } from './theme';

export function EditorScreen({ theme, onCreate }: { theme: Theme; onCreate: (initialAction: AddSoundAction) => void }) {
  return <ScrollView style={styles.root} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <AddSoundSources theme={theme} onSelect={onCreate} />
  </ScrollView>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { paddingTop: 6, paddingBottom: 20 },
});
