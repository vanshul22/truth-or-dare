import { useEffect, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, ScrollView, Text, View } from "react-native";
import { usePalette } from "../theme";
import { Button, BUTTON, styles } from "./kit";

const BEHAVIOUR = "padding";

let openSheets = 0;
/** Whether any panel is on screen, so nothing opens itself over another one. */
export const anySheetOpen = () => openSheets > 0;

/** A panel that slides up over the game, staying above the keyboard. The phone's back button closes it. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const palette = usePalette();
  useEffect(() => {
    openSheets += 1;
    return () => void (openSheets -= 1);
  }, []);
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={BEHAVIOUR} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.6)" }}>
        <View style={{ maxHeight: "92%", backgroundColor: palette.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }} keyboardShouldPersistTaps="handled">
            <View style={[styles.row, { alignItems: "center" }]}>
              <Text accessibilityRole="header" style={{ flex: 1, color: palette.text, fontSize: 20, fontWeight: "800" }}>
                {title}
              </Text>
              <Button label="Close" kind={BUTTON.SECONDARY} onPress={onClose} />
            </View>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
