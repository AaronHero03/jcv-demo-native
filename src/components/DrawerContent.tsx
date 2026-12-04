import { Ionicons } from "@expo/vector-icons";
import { Alert, Image, StyleSheet, Text, View } from "react-native";
import { StackActions } from "@react-navigation/native";
import {
	DrawerContentScrollView,
	DrawerItem,
	DrawerItemList,
	type DrawerContentComponentProps,
} from "@react-navigation/drawer";
import { useAppState } from "../context/AppStateContext";
import { colors } from "../theme/colors";

const jcvRing = require("../../assets/jcv_ring.png");

// Contenido del drawer: encabezado de marca + opciones + cerrar sesión.
export default function DrawerContent(props: DrawerContentComponentProps) {
	const { userMode, userEmail, isTecVerified, logout } = useAppState();
	const subtitle =
		userMode === "user" && userEmail ? userEmail : "Modo invitado";

	return (
		<DrawerContentScrollView
			{...props}
			contentContainerStyle={{ paddingTop: 0 }}
		>
			<View style={styles.head}>
				<View style={styles.logo}>
					<Image
						source={jcvRing}
						style={styles.logoImage}
						resizeMode="contain"
						accessibilityLabel="Isotipo de Jalisco Cómo Vamos"
					/>
				</View>
				<View style={styles.brandCol}>
					<Text style={styles.brand}>Jalisco Cómo Vamos</Text>
					<View style={styles.subRow}>
						<Text style={styles.sub} numberOfLines={1}>
							{subtitle}
						</Text>
						{userMode === "user" && isTecVerified ? (
							<Ionicons
								name="school"
								size={14}
								color={colors.yellow}
								accessibilityLabel="Comunidad Tec verificada"
							/>
						) : null}
					</View>
				</View>
			</View>
			<DrawerItemList {...props} />
			<DrawerItem
				label="Cerrar sesión"
				icon={({ color, size }) => (
					<Ionicons name="log-out" size={size} color={color} />
				)}
				onPress={async () => {
					try { await logout(); } catch { Alert.alert("No se pudo cerrar la sesión", "Inténtalo de nuevo."); return; }
					props.navigation
						.getParent()
						?.dispatch(StackActions.replace("Welcome"));
				}}
			/>
		</DrawerContentScrollView>
	);
}

const styles = StyleSheet.create({
	head: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		padding: 18,
		paddingTop: 48,
		marginBottom: 8,
		backgroundColor: colors.navy,
	},
	logo: {
		width: 42,
		height: 42,
		borderRadius: 21,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: colors.white,
		padding: 4,
	},
	logoImage: { width: 32, height: 32 },
	brandCol: { flex: 1 },
	brand: { color: colors.white, fontSize: 16, fontWeight: "700" },
	subRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
	sub: { color: "rgba(255,255,255,0.75)", fontSize: 12, flexShrink: 1 },
});
