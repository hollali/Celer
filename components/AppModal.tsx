import React from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";

interface AppModalProps {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** "sheet" slides up from the bottom, "center" fades in the middle. */
  variant?: "sheet" | "center";
}

/**
 * Thin wrapper over React Native's Modal.
 * Replaces react-native-modal, which relies on the removed InteractionManager.
 */
export function AppModal({ visible, onClose, children, variant = "sheet" }: AppModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType={variant === "sheet" ? "slide" : "fade"}
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View
        style={[
          styles.backdrop,
          { justifyContent: variant === "sheet" ? "flex-end" : "center" },
          variant === "center" && styles.centerPadding,
        ]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close dialog"
          accessibilityRole="button"
        />
        <View>{children}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  centerPadding: {
    paddingHorizontal: 24,
  },
});
