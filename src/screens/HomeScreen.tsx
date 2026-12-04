import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, type ParamListBase } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useOpenAssistant } from '../components/AskAssistantButton';
import DataStatusBanner from '../components/DataStatusBanner';
import FilterBar from '../components/FilterBar';
import Hero from '../components/Hero';
import IndicatorCard from '../components/IndicatorCard';
import NavRow from '../components/NavRow';
import { useAppState } from '../context/AppStateContext';
import { DEFAULT_FILTER, type IndicatorFilter } from '../data/filters';
import { datasetMeta, indicators } from '../data/indicators';
import { toCardMetric } from '../data/indicatorSummaries';
import { summarizeOrigin, useIndicatorsStats } from '../hooks/useIndicatorStats';
import { colors, tabTheme } from '../theme/colors';

const ASK_EXAMPLES = [
  '¿Qué tan satisfechos están los jóvenes con su vida?',
  '¿Cómo se compara la felicidad entre hombres y mujeres?',
];

export default function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ParamListBase>>();
  const openAssistant = useOpenAssistant('inicio');
  const { userMode, userFirstName, isFavorite, toggleFavorite } = useAppState();
  const theme = tabTheme.inicio;
  const featured = indicators.slice(0, 3);
  const [filter, setFilter] = useState<IndicatorFilter>(DEFAULT_FILTER);
  const { results, loading } = useIndicatorsStats(
    featured.map((i) => i.id),
    filter
  );

  const firstName = userFirstName?.trim();
  const greeting =
    userMode === 'user' && firstName
      ? `Hola, ${firstName}`
      : userMode === 'user'
        ? 'Hola, Explorador'
        : 'Bienvenido, Explorador';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Hero
        page={{
          icon: 'home',
          title: greeting,
          text: `${datasetMeta.name} · ${datasetMeta.totalRespondents} jóvenes encuestados en el AMG.`,
        }}
        color={theme.color}
        ink={theme.ink}
      />

      {/* El asistente es una función principal: a la vista desde el inicio, no al final de la pantalla. */}
      <View style={styles.askCard}>
        <View style={styles.askTitleRow}>
          <Ionicons name="sparkles" size={20} color={colors.navy} />
          <Text style={styles.askTitle}>Pregúntale al asistente</Text>
        </View>
        <Text style={styles.askText}>
          Haz preguntas sobre la encuesta con tus palabras. Responde con datos y cita sus fuentes.
        </Text>
        {ASK_EXAMPLES.map((q) => (
          <Pressable
            key={q}
            onPress={() => openAssistant(q)}
            accessibilityRole="button"
            accessibilityLabel={`Preguntar: ${q}`}
            style={styles.askChip}
          >
            <Text style={styles.askChipText}>{q}</Text>
          </Pressable>
        ))}
        <Pressable
          onPress={() => openAssistant()}
          accessibilityRole="button"
          accessibilityLabel="Abrir el asistente de IA"
          style={styles.askButton}
        >
          <Text style={styles.askButtonText}>Escribir mi pregunta</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Indicadores destacados</Text>
      <FilterBar value={filter} onChange={setFilter} accentColor={theme.color} accentInk={theme.ink} />
      <DataStatusBanner result={summarizeOrigin(Object.values(results))} loading={loading} />
      {featured.map((item) => (
        <IndicatorCard
          key={item.id}
          indicator={item}
          metric={results[item.id] ? toCardMetric(results[item.id]) : undefined}
          accentColor={theme.color}
          isFavorite={isFavorite(item.id)}
          onToggleFavorite={() => toggleFavorite(item.id)}
          onPress={() => navigation.push('indicador', { tab: 'inicio', indicatorId: item.id, filter })}
        />
      ))}

      <Text style={styles.sectionTitle}>Accesos rápidos</Text>
      <View style={styles.links}>
        <NavRow
          icon="search"
          label="Explorar todos los indicadores"
          tint={colors.orange}
          onPress={() => navigation.navigate('explorarTab')}
        />
        <NavRow
          icon="git-compare"
          label="Comparar AMG 2026 vs. Encuesta Tec"
          tint={colors.navy}
          onPress={() => navigation.push('comparar', { tab: 'inicio' })}
        />
        <NavRow
          icon="clipboard"
          label="Responder encuesta vigente"
          tint={colors.darkPink}
          onPress={() => navigation.navigate('participarTab')}
        />
        <NavRow
          icon="sparkles"
          label="Preguntar al asistente"
          tint={theme.color}
          onPress={() => navigation.push('asistente', { tab: 'inicio' })}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: colors.navy, marginTop: 6 },
  links: { gap: 10 },
  askCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    padding: 16,
    gap: 8,
    borderWidth: 2,
    borderColor: colors.yellow,
  },
  askTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  askTitle: { fontSize: 18, fontWeight: '800', color: colors.navy },
  askText: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  askChip: {
    backgroundColor: colors.background,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  askChipText: { fontSize: 14, color: colors.navy, fontWeight: '600' },
  askButton: { backgroundColor: colors.navy, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginTop: 4 },
  askButtonText: { color: colors.white, fontWeight: '800', fontSize: 15 },
});
