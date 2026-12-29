import { useState, type ReactNode } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Eye, EyeOff } from "lucide-react-native";

import { colors } from "../../theme/tokens";

type TextFieldProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  placeholder?: string;
  secureTextEntry?: boolean;
  onToggleSecure?: () => void;
  autoCapitalize?: "none" | "words" | "sentences" | "characters";
  keyboardType?: "default" | "email-address" | "phone-pad" | "number-pad";
  autoComplete?: "email" | "password" | "name" | "tel" | "off";
  textContentType?: "emailAddress" | "password" | "name" | "telephoneNumber" | "newPassword" | "none";
  maxLength?: number;
  multiline?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
};

export function TextField({
  label,
  value,
  onChangeText,
  error,
  placeholder,
  secureTextEntry,
  onToggleSecure,
  autoCapitalize = "none",
  keyboardType = "default",
  autoComplete = "off",
  textContentType = "none",
  maxLength,
  multiline = false,
  onFocus,
  onBlur,
}: TextFieldProps) {
  const [focused, setFocused] = useState(false);
  const borderClass = error ? "border-urgency-stop" : focused ? "border-secondary" : "border-inputBorder focus-within:border-secondary";

  return (
    <View className="gap-2">
      <Text className="font-body-medium text-sm text-ink">{label}</Text>
      <View className={`flex-row items-center rounded-xl border bg-input ${borderClass}`}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          secureTextEntry={secureTextEntry}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          keyboardType={keyboardType}
          autoComplete={autoComplete}
          textContentType={textContentType}
          maxLength={maxLength}
          multiline={multiline}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          accessibilityLabel={label}
          className="flex-1 px-4 py-4 font-body text-base text-ink"
          style={{ color: colors.ink, minHeight: multiline ? 96 : undefined, textAlignVertical: multiline ? "top" : "center" }}
        />
        {onToggleSecure ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={secureTextEntry ? "Şifreyi göster" : "Şifreyi gizle"}
            onPress={onToggleSecure}
            className="px-4 py-4"
          >
            {secureTextEntry ? (
              <Eye color={colors.muted} size={20} strokeWidth={1.75} />
            ) : (
              <EyeOff color={colors.muted} size={20} strokeWidth={1.75} />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? <Text className="font-body text-sm leading-5 text-urgency-stop">{error}</Text> : null}
    </View>
  );
}

export function InlineLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} className="items-center py-2">
      <Text className="font-body-medium text-base text-ink">{label}</Text>
    </Pressable>
  );
}

export function FormNotice({ children }: { children: ReactNode }) {
  return <Text className="font-body text-sm leading-5 text-urgency-stop">{children}</Text>;
}
