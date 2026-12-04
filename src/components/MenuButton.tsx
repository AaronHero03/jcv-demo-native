import { Ionicons } from "@expo/vector-icons";
import { Pressable } from "react-native";
import { DrawerActions, useNavigation } from "@react-navigation/native";

export default function MenuButton({ color }: { color: string }) {
	const navigation = useNavigation();
	return (
		<Pressable
			onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
			accessibilityLabel="Abrir menú"
			hitSlop={12}
			style={{ paddingHorizontal: 8 }}
		>
			<Ionicons name="menu" size={28} color={color} />
		</Pressable>
	);
}
