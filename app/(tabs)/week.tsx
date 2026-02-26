import React, { useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Colors from "@/constants/colors";
import { useReadings, getBPCategory, getCategoryLabel, Reading } from "@/context/readings";

const CATEGORY_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  normal: { bg: Colors.normalBg, text: Colors.normal, dot: Colors.normal },
  elevated: { bg: Colors.elevatedBg, text: Colors.elevated, dot: Colors.elevated },
  high1: { bg: "#FFF3E0", text: "#E65100", dot: "#E65100" },
  high2: { bg: Colors.highBg, text: Colors.high, dot: Colors.high },
  crisis: { bg: Colors.crisisBg, text: Colors.crisis, dot: Colors.crisis },
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

function getLast7Days(): { date: string; label: string; short: string }[] {
  const days = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = formatDate(d);
    const isToday = i === 0;
    const isYesterday = i === 1;
    days.push({
      date: dateStr,
      label: isToday ? "Today" : isYesterday ? "Yesterday" : d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }),
      short: isToday ? "Today" : DAYS[d.getDay()],
    });
  }
  return days;
}

function StatChip({ label, value, unit, color }: { label: string; value: string; unit: string; color: string }) {
  return (
    <View style={styles.statChip}>
      <View style={[styles.statDot, { backgroundColor: color }]} />
      <View>
        <Text style={[styles.statValue, { color }]}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
        <Text style={styles.statUnit}>{unit}</Text>
      </View>
    </View>
  );
}

function DayRow({ date, label, reading }: { date: string; label: string; reading?: Reading }) {
  const isToday = formatDate(new Date()) === date;
  const cat = reading ? getBPCategory(reading.systolic, reading.diastolic) : null;
  const catColors = cat ? CATEGORY_COLORS[cat] : null;

  return (
    <View style={[styles.dayRow, isToday && styles.dayRowToday]}>
      <View style={styles.dayLabel}>
        <Text style={[styles.dayLabelText, isToday && styles.dayLabelToday]}>{label}</Text>
        {isToday && <View style={styles.todayDot} />}
      </View>
      {reading && catColors ? (
        <View style={styles.dayReading}>
          <View style={styles.dayValues}>
            <Text style={[styles.dayVal, { color: Colors.systolic }]}>{reading.systolic}</Text>
            <Text style={styles.daySep}>/</Text>
            <Text style={[styles.dayVal, { color: Colors.diastolic }]}>{reading.diastolic}</Text>
            <Text style={styles.dayMmhg}> mmHg</Text>
          </View>
          <View style={styles.dayPulseRow}>
            <Ionicons name="pulse" size={12} color={Colors.pulse} />
            <Text style={[styles.dayPulseVal, { color: Colors.pulse }]}>{reading.pulse} bpm</Text>
          </View>
          <View style={[styles.dayCategory, { backgroundColor: catColors.bg }]}>
            <Text style={[styles.dayCategoryText, { color: catColors.text }]}>{getCategoryLabel(cat!)}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.dayEmpty}>
          <Text style={styles.dayEmptyText}>No reading</Text>
        </View>
      )}
    </View>
  );
}

export default function WeekScreen() {
  const insets = useSafeAreaInsets();
  const { readings, isLoading } = useReadings();
  const days = useMemo(() => getLast7Days(), []);

  const weekReadings = useMemo(() => {
    const map: Record<string, Reading> = {};
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    readings.forEach((r) => {
      if (new Date(r.date) >= cutoff) {
        if (!map[r.date] || new Date(r.date) > new Date(map[r.date].date)) {
          map[r.date] = r;
        }
      }
    });
    return map;
  }, [readings]);

  const stats = useMemo(() => {
    const values = Object.values(weekReadings);
    if (values.length === 0) return null;
    const avgSys = Math.round(values.reduce((a, r) => a + r.systolic, 0) / values.length);
    const avgDia = Math.round(values.reduce((a, r) => a + r.diastolic, 0) / values.length);
    const avgPulse = Math.round(values.reduce((a, r) => a + r.pulse, 0) / values.length);
    const maxSys = Math.max(...values.map((r) => r.systolic));
    const minSys = Math.min(...values.map((r) => r.systolic));
    return { avgSys, avgDia, avgPulse, maxSys, minSys, count: values.length };
  }, [weekReadings]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  return (
    <ScrollView
      style={[styles.container, { paddingTop: topPad }]}
      contentContainerStyle={[styles.content, { paddingBottom: botPad + 120 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Ionicons name="calendar" size={26} color={Colors.primary} />
        <Text style={styles.headerTitle}>This Week</Text>
      </View>

      {stats ? (
        <View style={styles.statsCard}>
          <Text style={styles.statsTitle}>Weekly Averages</Text>
          <Text style={styles.statsSubtitle}>{stats.count} of 7 days recorded</Text>
          <View style={styles.statsRow}>
            <StatChip label="Systolic" value={`${stats.avgSys}`} unit="mmHg" color={Colors.systolic} />
            <StatChip label="Diastolic" value={`${stats.avgDia}`} unit="mmHg" color={Colors.diastolic} />
            <StatChip label="Pulse" value={`${stats.avgPulse}`} unit="bpm" color={Colors.pulse} />
          </View>
          <View style={styles.rangeRow}>
            <Ionicons name="arrow-down" size={12} color={Colors.textTertiary} />
            <Text style={styles.rangeText}>Low: {stats.minSys} sys</Text>
            <Ionicons name="arrow-up" size={12} color={Colors.textTertiary} style={{ marginLeft: 12 }} />
            <Text style={styles.rangeText}>High: {stats.maxSys} sys</Text>
          </View>
        </View>
      ) : (
        !isLoading && (
          <View style={styles.noDataCard}>
            <Ionicons name="calendar-outline" size={32} color={Colors.textTertiary} />
            <Text style={styles.noDataText}>No readings this week</Text>
            <Text style={styles.noDataSub}>Log a reading on the Log tab to get started</Text>
          </View>
        )
      )}

      <View style={styles.legend}>
        {["normal", "elevated", "high1", "high2"].map((cat) => (
          <View key={cat} style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: CATEGORY_COLORS[cat].dot }]} />
            <Text style={styles.legendText}>{getCategoryLabel(cat as any)}</Text>
          </View>
        ))}
      </View>

      <View style={styles.daysList}>
        {days.map(({ date, label }) => (
          <DayRow
            key={date}
            date={date}
            label={label}
            reading={weekReadings[date]}
          />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    padding: 20,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: "Rubik_700Bold",
    color: Colors.textPrimary,
  },
  statsCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 18,
    gap: 12,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 3,
  },
  statsTitle: {
    fontSize: 16,
    fontFamily: "Rubik_700Bold",
    color: Colors.textPrimary,
  },
  statsSubtitle: {
    fontSize: 12,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    marginTop: -8,
  },
  statsRow: {
    flexDirection: "row",
    gap: 12,
  },
  statChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 10,
  },
  statDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statValue: {
    fontSize: 20,
    fontFamily: "Rubik_700Bold",
  },
  statLabel: {
    fontSize: 10,
    fontFamily: "Rubik_500Medium",
    color: Colors.textSecondary,
  },
  statUnit: {
    fontSize: 9,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
  },
  rangeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  rangeText: {
    fontSize: 12,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
  },
  noDataCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    gap: 8,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 2,
  },
  noDataText: {
    fontSize: 16,
    fontFamily: "Rubik_600SemiBold",
    color: Colors.textSecondary,
  },
  noDataSub: {
    fontSize: 13,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    textAlign: "center",
  },
  legend: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontFamily: "Rubik_400Regular",
    color: Colors.textSecondary,
  },
  daysList: {
    gap: 8,
  },
  dayRow: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    gap: 8,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 4,
    elevation: 1,
  },
  dayRowToday: {
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  dayLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dayLabelText: {
    fontSize: 13,
    fontFamily: "Rubik_500Medium",
    color: Colors.textSecondary,
  },
  dayLabelToday: {
    color: Colors.primary,
    fontFamily: "Rubik_700Bold",
  },
  todayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  dayReading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
  },
  dayValues: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
  },
  dayVal: {
    fontSize: 22,
    fontFamily: "Rubik_700Bold",
  },
  daySep: {
    fontSize: 18,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
  },
  dayMmhg: {
    fontSize: 11,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
  },
  dayPulseRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  dayPulseVal: {
    fontSize: 13,
    fontFamily: "Rubik_500Medium",
  },
  dayCategory: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  dayCategoryText: {
    fontSize: 10,
    fontFamily: "Rubik_600SemiBold",
  },
  dayEmpty: {
    paddingVertical: 4,
  },
  dayEmptyText: {
    fontSize: 13,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    fontStyle: "italic",
  },
});
