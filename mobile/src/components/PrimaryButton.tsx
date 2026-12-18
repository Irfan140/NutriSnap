import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  type ViewStyle,
} from "react-native";
import { useTheme, radius } from "@/src/theme/index";
import { Typography } from "@/src/components/Typography";

type Variant = "primary" | "secondary" | "danger" | "outline";

interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityHint?: string;
}

export default function PrimaryButton({
  label,
  onPress,
  icon,
  variant = "primary",
  loading = false,
  disabled = false,
  style,
  accessibilityHint,
}: PrimaryButtonProps) {
  const { colors, buttonShadow } = useTheme();
  const isDisabled = disabled || loading;

  const bgMap: Record<Variant, string> = {
    primary: colors.action,
    secondary: colors.primaryMuted,
    danger: colors.danger,
    outline: "transparent",
  };

  const fgMap: Record<Variant, string> = {
    primary: colors.textInverse,
    secondary: colors.textPrimary,
    danger: colors.textInverse,
    outline: colors.danger,
  };

  const foreground = fgMap[variant];
  const background = bgMap[variant];
  const isOutline = variant === "outline";

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      hitSlop={4}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.base,
        {
          backgroundColor: background,
          borderColor: isOutline ? colors.danger : "transparent",
          opacity: isDisabled ? 0.55 : 1,
        },
        !isOutline && variant !== "secondary" && buttonShadow,
        isOutline && { borderWidth: 1.5 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <>
          {icon ? (
            <Ionicons name={icon} size={20} color={foreground} style={styles.icon} />
          ) : null}
          <Typography preset="button" style={{ color: foreground }}>
            {label}
          </Typography>
        </>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: radius.full,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  icon: {
    marginRight: 8,
  },
});
