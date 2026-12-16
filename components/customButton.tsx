import { ActivityIndicator, Text, TouchableOpacity } from "react-native";

import { ButtonProps } from "@/types/type";
import { a11yButton } from "@/lib/accessibility";

const getBgVariantStyle = (variant: ButtonProps["bgVariant"]) => {
  switch (variant) {
    case "secondary":
      return "bg-gray-500 dark:bg-dark-text-secondary";
    case "danger":
      return "bg-red-500";
    case "success":
      return "bg-green-500";
    case "outline":
      return "bg-transparent border-neutral-300 dark:border-dark-border border-[0.5px]";
    default:
      return "bg-primary-500";
  }
};

const getTextVariantStyle = (variant: ButtonProps["textVariant"]) => {
  switch (variant) {
    case "primary":
      return "text-black dark:text-dark-text";
    case "secondary":
      return "text-gray-100";
    case "danger":
      return "text-red-100";
    case "success":
      return "text-green-100";
    default:
      return "text-white";
  }
};

const CustomButton = ({
  onPress,
  title,
  bgVariant = "primary",
  textVariant = "default",
  IconLeft,
  IconRight,
  className,
  disabled,
  loading,
  ...props
}: ButtonProps) => {
  const isDisabled = disabled || loading;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      className={`flex flex-row items-center justify-center rounded-full p-3 shadow-md shadow-neutral-400/70 dark:shadow-dark-border ${getBgVariantStyle(bgVariant)} ${isDisabled ? "opacity-50" : ""} ${className}`}
      {...a11yButton(title, loading ? "Loading" : undefined, isDisabled)}
      {...props}
    >
      {loading ? (
        <ActivityIndicator color="white" />
      ) : (
        <>
          {IconLeft && <IconLeft />}
          <Text className={`text-lg font-bold ${getTextVariantStyle(textVariant)}`}>{title}</Text>
          {IconRight && <IconRight />}
        </>
      )}
    </TouchableOpacity>
  );
};

export default CustomButton;
