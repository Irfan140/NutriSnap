import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { Brand } from "@/src/components/Typography";
import { radius, spacing } from "@/src/theme/index";

export function Wordmark() {
  return (
    <View style={styles.row}>
      <Image source={require("../../assets/images/icon.png")} style={styles.icon} />
      <Brand>NutriSnap</Brand>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  icon: { width: 40, height: 40, borderRadius: radius.md },
});
