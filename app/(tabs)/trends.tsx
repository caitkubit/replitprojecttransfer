import React, { useState, useMemo, useCallback, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Platform,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Path, Line, Circle, Text as SvgText, Defs, LinearGradient, Stop } from "react-native-svg";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system/legacy";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Colors from "@/constants/colors";
import { useReadings, getBPCategory, getCategoryLabel, Reading } from "@/context/readings";

const NAME_KEY_FIRST = "@bp_first_name";
const NAME_KEY_LAST = "@bp_last_name";

type TimeRange = "week" | "month" | "6months" | "year";

const RANGES: { key: TimeRange; label: string; days: number }[] = [
  { key: "week", label: "1W", days: 7 },
  { key: "month", label: "1M", days: 30 },
  { key: "6months", label: "6M", days: 183 },
  { key: "year", label: "1Y", days: 365 },
];

const CHART_W = 340;
const CHART_H = 180;
const PAD_L = 40;
const PAD_R = 12;
const PAD_T = 12;
const PAD_B = 24;

function formatShortDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T12:00:00");
  if (days <= 7) return ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][d.getDay()];
  if (days <= 30) return `${d.getMonth() + 1}/${d.getDate()}`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function buildPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = (prev.x + curr.x) / 2;
    d += ` C ${cx} ${prev.y} ${cx} ${curr.y} ${curr.x} ${curr.y}`;
  }
  return d;
}

function LineChart({ readings, days }: { readings: Reading[]; days: number }) {
  if (readings.length === 0) return null;

  const allSys = readings.map((r) => r.systolic);
  const allDia = readings.map((r) => r.diastolic);
  const allPul = readings.map((r) => r.pulse);
  const allVals = [...allSys, ...allDia, ...allPul];
  const minVal = Math.max(0, Math.min(...allVals) - 10);
  const maxVal = Math.max(...allVals) + 10;

  const plotW = CHART_W - PAD_L - PAD_R;
  const plotH = CHART_H - PAD_T - PAD_B;

  const toX = (i: number) =>
    PAD_L + (readings.length > 1 ? (i / (readings.length - 1)) * plotW : plotW / 2);
  const toY = (v: number) =>
    PAD_T + plotH - ((v - minVal) / (maxVal - minVal)) * plotH;

  const sysPoints = readings.map((r, i) => ({ x: toX(i), y: toY(r.systolic) }));
  const diaPoints = readings.map((r, i) => ({ x: toX(i), y: toY(r.diastolic) }));
  const pulPoints = readings.map((r, i) => ({ x: toX(i), y: toY(r.pulse) }));

  const yTicks = [minVal, (minVal + maxVal) / 2, maxVal].map(Math.round);

  const labelStep = Math.max(1, Math.floor(readings.length / 5));
  const labelIndices = readings.map((_, i) => i).filter((i) => i % labelStep === 0 || i === readings.length - 1);

  return (
    <Svg width={CHART_W} height={CHART_H}>
      <Defs>
        <LinearGradient id="sysGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={Colors.systolic} stopOpacity="0.2" />
          <Stop offset="1" stopColor={Colors.systolic} stopOpacity="0" />
        </LinearGradient>
        <LinearGradient id="diaGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={Colors.diastolic} stopOpacity="0.15" />
          <Stop offset="1" stopColor={Colors.diastolic} stopOpacity="0" />
        </LinearGradient>
      </Defs>

      {yTicks.map((tick) => (
        <React.Fragment key={tick}>
          <Line
            x1={PAD_L} y1={toY(tick)}
            x2={CHART_W - PAD_R} y2={toY(tick)}
            stroke={Colors.border} strokeWidth="1" strokeDasharray="4,4"
          />
          <SvgText
            x={PAD_L - 4} y={toY(tick) + 4}
            fontSize="9" fill={Colors.textTertiary}
            textAnchor="end" fontFamily="Rubik_400Regular"
          >
            {tick}
          </SvgText>
        </React.Fragment>
      ))}

      <Path d={buildPath(sysPoints)} fill="url(#sysGrad)" stroke="none" />
      <Path d={buildPath(sysPoints)} fill="none" stroke={Colors.systolic} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      <Path d={buildPath(diaPoints)} fill="url(#diaGrad)" stroke="none" />
      <Path d={buildPath(diaPoints)} fill="none" stroke={Colors.diastolic} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      <Path d={buildPath(pulPoints)} fill="none" stroke={Colors.pulse} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="5,3" />

      {readings.length <= 14 && sysPoints.map((pt, i) => (
        <Circle key={`s${i}`} cx={pt.x} cy={pt.y} r="3.5" fill={Colors.systolic} />
      ))}
      {readings.length <= 14 && diaPoints.map((pt, i) => (
        <Circle key={`d${i}`} cx={pt.x} cy={pt.y} r="3.5" fill={Colors.diastolic} />
      ))}

      {labelIndices.map((i) => (
        <SvgText
          key={i}
          x={toX(i)} y={CHART_H - 4}
          fontSize="8.5" fill={Colors.textTertiary}
          textAnchor="middle" fontFamily="Rubik_400Regular"
        >
          {formatShortDate(readings[i].date, days)}
        </SvgText>
      ))}
    </Svg>
  );
}

function generatePdfHtml(readings: Reading[], rangeLabel: string, userName?: string): string {
  const rows = [...readings]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .map((r) => {
      const cat = getBPCategory(r.systolic, r.diastolic);
      const d = new Date(r.date + "T12:00:00");
      const dateStr = d.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
      const catLabel = getCategoryLabel(cat);
      const catColor = cat === "normal" ? "#2E7D32" : cat === "elevated" ? "#F57F17" : cat === "high1" ? "#E65100" : cat === "high2" ? "#C62828" : "#6A1B9A";
      return `<tr>
        <td>${dateStr}</td>
        <td style="color:#E53935;font-weight:600">${r.systolic}</td>
        <td style="color:#FF7043;font-weight:600">${r.diastolic}</td>
        <td style="color:#1E88E5;font-weight:600">${r.pulse}</td>
        <td><span style="color:${catColor};font-weight:600">${catLabel}</span></td>
      </tr>`;
    })
    .join("");

  const generated = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const title = userName ? `${userName}'s BP Tracker Report` : "BP Tracker Report";

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<style>
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; margin: 0; padding: 32px; color: #0D1B2A; background: #fff; }
  h1 { font-size: 26px; color: #1A56A4; margin: 0 0 4px; }
  .subtitle { font-size: 13px; color: #5A6E82; margin-bottom: 24px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th { background: #1A56A4; color: #fff; padding: 10px 12px; text-align: left; font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; }
  td { padding: 10px 12px; font-size: 13px; border-bottom: 1px solid #E2E8F0; }
  tr:nth-child(even) { background: #F7FAFC; }
  .footer { margin-top: 32px; font-size: 11px; color: #9EB0C2; border-top: 1px solid #E2E8F0; padding-top: 12px; }
  .header-row { display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
  .heart { width: 36px; height: 36px; }
</style>
</head>
<body>
  <h1>${title}</h1>
  <p class="subtitle">Time range: ${rangeLabel} &nbsp;&bull;&nbsp; ${readings.length} reading${readings.length !== 1 ? "s" : ""} &nbsp;&bull;&nbsp; Generated ${generated}</p>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Systolic</th>
        <th>Diastolic</th>
        <th>Pulse</th>
        <th>Category</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="5" style="text-align:center;color:#9EB0C2;padding:24px">No readings in this time range</td></tr>'}</tbody>
  </table>
  <div class="footer">BP Tracker &mdash; For informational purposes only. Consult your healthcare provider for medical advice.</div>
</body>
</html>`;
}

export default function TrendsScreen() {
  const insets = useSafeAreaInsets();
  const { getReadingsForRange } = useReadings();
  const [range, setRange] = useState<TimeRange>("month");
  const [exporting, setExporting] = useState(false);
  const [exportRange, setExportRange] = useState<TimeRange>("month");
  const [showExportModal, setShowExportModal] = useState(false);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");

  useEffect(() => {
    AsyncStorage.multiGet([NAME_KEY_FIRST, NAME_KEY_LAST]).then((pairs) => {
      if (pairs[0][1]) setFirstName(pairs[0][1]);
      if (pairs[1][1]) setLastName(pairs[1][1]);
    });
  }, []);

  const rangeInfo = RANGES.find((r) => r.key === range)!;
  const readings = useMemo(() => getReadingsForRange(rangeInfo.days), [getReadingsForRange, range, rangeInfo.days]);

  const stats = useMemo(() => {
    if (readings.length === 0) return null;
    return {
      avgSys: Math.round(readings.reduce((a, r) => a + r.systolic, 0) / readings.length),
      avgDia: Math.round(readings.reduce((a, r) => a + r.diastolic, 0) / readings.length),
      avgPulse: Math.round(readings.reduce((a, r) => a + r.pulse, 0) / readings.length),
    };
  }, [readings]);

  const handleExport = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const info = RANGES.find((r) => r.key === exportRange)!;
    const exportReadings = getReadingsForRange(info.days);
    const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(" ");

    // Persist the name for next time
    await AsyncStorage.multiSet([
      [NAME_KEY_FIRST, firstName.trim()],
      [NAME_KEY_LAST, lastName.trim()],
    ]);

    // Close the modal first and wait for its dismiss animation to fully finish
    // before triggering anything else — otherwise iOS can block the share sheet
    setShowExportModal(false);
    await new Promise<void>((resolve) => setTimeout(resolve, 500));

    setExporting(true);
    try {
      const html = generatePdfHtml(exportReadings, info.label, fullName || undefined);
      const { uri } = await Print.printToFileAsync({ html });

      // Rename to a readable filename: "BP Tracker Report MM-DD-YY.pdf"
      // toLocaleDateString pulls the date from the user's device clock and
      // timezone, so it is always correct regardless of where they live.
      const now = new Date();
      const [mm, dd, yy] = now
        .toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "2-digit" })
        .split("/");
      const fileName = `BP Tracker Report ${mm}-${dd}-${yy}.pdf`;
      const destUri = `${FileSystem.documentDirectory}${fileName}`;
      try {
        await FileSystem.deleteAsync(destUri, { idempotent: true });
        await FileSystem.moveAsync({ from: uri, to: destUri });
      } catch {
        // If rename fails, fall back to the original temp URI
      }
      const shareUri = (await FileSystem.getInfoAsync(destUri)).exists ? destUri : uri;

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(shareUri, {
          UTI: "com.adobe.pdf",
          mimeType: "application/pdf",
        });
      } else {
        Alert.alert("PDF Saved", `Report saved to:\n${shareUri}`);
      }
    } catch (e: any) {
      const msg: string = e?.message ?? "";
      if (!msg.toLowerCase().includes("cancel")) {
        console.error("PDF export error:", e);
        Alert.alert("Export Failed", "Could not generate the report. Please try again.");
      }
    } finally {
      setExporting(false);
    }
  }, [exportRange, getReadingsForRange, firstName, lastName]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  return (
    <ScrollView
      style={[styles.container, { paddingTop: topPad }]}
      contentContainerStyle={[styles.content, { paddingBottom: botPad + 120 }]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Ionicons name="trending-up" size={26} color={Colors.primary} />
          <Text style={styles.headerTitle}>Trends</Text>
        </View>
        <Pressable
          style={styles.exportBtn}
          onPress={() => setShowExportModal(true)}
          disabled={exporting}
        >
          {exporting ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <>
              <Ionicons name="document-text-outline" size={16} color={Colors.primary} />
              <Text style={styles.exportBtnText}>Export PDF</Text>
            </>
          )}
        </Pressable>
      </View>

      <View style={styles.rangeSelector}>
        {RANGES.map((r) => (
          <Pressable
            key={r.key}
            style={[styles.rangeBtn, range === r.key && styles.rangeBtnActive]}
            onPress={() => {
              Haptics.selectionAsync();
              setRange(r.key);
            }}
          >
            <Text style={[styles.rangeBtnText, range === r.key && styles.rangeBtnTextActive]}>
              {r.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.chartCard}>
        {readings.length > 0 ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <LineChart readings={readings} days={rangeInfo.days} />
            </ScrollView>
            <View style={styles.chartLegend}>
              <View style={styles.legendItem}>
                <View style={[styles.legendLine, { backgroundColor: Colors.systolic }]} />
                <Text style={styles.legendText}>Systolic</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendLine, { backgroundColor: Colors.diastolic }]} />
                <Text style={styles.legendText}>Diastolic</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendLineDash, { borderColor: Colors.pulse }]} />
                <Text style={styles.legendText}>Pulse</Text>
              </View>
            </View>
          </>
        ) : (
          <View style={styles.chartEmpty}>
            <Ionicons name="bar-chart-outline" size={36} color={Colors.textTertiary} />
            <Text style={styles.chartEmptyText}>No data for this period</Text>
            <Text style={styles.chartEmptySub}>Log some readings to see your trends</Text>
          </View>
        )}
      </View>

      {stats && (
        <View style={styles.avgCard}>
          <Text style={styles.avgTitle}>Period Averages</Text>
          <Text style={styles.avgCount}>{readings.length} readings</Text>
          <View style={styles.avgRow}>
            <View style={[styles.avgItem, { borderTopColor: Colors.systolic }]}>
              <Text style={[styles.avgVal, { color: Colors.systolic }]}>{stats.avgSys}</Text>
              <Text style={styles.avgLabel}>Systolic</Text>
              <Text style={styles.avgUnit}>mmHg</Text>
            </View>
            <View style={[styles.avgItem, { borderTopColor: Colors.diastolic }]}>
              <Text style={[styles.avgVal, { color: Colors.diastolic }]}>{stats.avgDia}</Text>
              <Text style={styles.avgLabel}>Diastolic</Text>
              <Text style={styles.avgUnit}>mmHg</Text>
            </View>
            <View style={[styles.avgItem, { borderTopColor: Colors.pulse }]}>
              <Text style={[styles.avgVal, { color: Colors.pulse }]}>{stats.avgPulse}</Text>
              <Text style={styles.avgLabel}>Pulse</Text>
              <Text style={styles.avgUnit}>bpm</Text>
            </View>
          </View>
        </View>
      )}

      <View style={styles.refCard}>
        <Text style={styles.refTitle}>BP Reference</Text>
        {[
          { label: "Normal", range: "< 120 / < 80", color: Colors.normal },
          { label: "Elevated", range: "120-129 / < 80", color: Colors.elevated },
          { label: "High Stage 1", range: "130-139 / 80-89", color: "#E65100" },
          { label: "High Stage 2", range: "≥ 140 / ≥ 90", color: Colors.high },
          { label: "Crisis", range: "> 180 / > 120", color: Colors.crisis },
        ].map(({ label, range: r, color }) => (
          <View key={label} style={styles.refRow}>
            <View style={[styles.refDot, { backgroundColor: color }]} />
            <Text style={styles.refLabel}>{label}</Text>
            <Text style={styles.refRange}>{r}</Text>
          </View>
        ))}
      </View>

      <Modal
        visible={showExportModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowExportModal(false)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setShowExportModal(false)}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>Export PDF Report</Text>
            <Text style={styles.modalSub}>Your name will appear in the report title</Text>
            <View style={styles.nameRow}>
              <TextInput
                style={styles.nameInput}
                value={firstName}
                onChangeText={setFirstName}
                placeholder="First name"
                placeholderTextColor={Colors.textTertiary}
                autoCapitalize="words"
                returnKeyType="next"
              />
              <TextInput
                style={styles.nameInput}
                value={lastName}
                onChangeText={setLastName}
                placeholder="Last name"
                placeholderTextColor={Colors.textTertiary}
                autoCapitalize="words"
                returnKeyType="done"
              />
            </View>
            <Text style={styles.modalSub}>Select the time range to export</Text>
            <View style={styles.exportRanges}>
              {RANGES.map((r) => (
                <Pressable
                  key={r.key}
                  style={[styles.exportRangeBtn, exportRange === r.key && styles.exportRangeBtnActive]}
                  onPress={() => setExportRange(r.key)}
                >
                  <Text style={[styles.exportRangeBtnText, exportRange === r.key && styles.exportRangeBtnTextActive]}>
                    {r.label === "1W" ? "Last Week" : r.label === "1M" ? "Last Month" : r.label === "6M" ? "Last 6 Months" : "Last Year"}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable style={styles.exportConfirmBtn} onPress={handleExport}>
              <Ionicons name="document-text" size={18} color="#fff" />
              <Text style={styles.exportConfirmText}>Generate & Share PDF</Text>
            </Pressable>
            <Pressable style={styles.cancelBtn} onPress={() => setShowExportModal(false)}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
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
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerTitle: {
    fontSize: 28,
    fontFamily: "Rubik_700Bold",
    color: Colors.textPrimary,
  },
  exportBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.primaryLight,
    borderRadius: 20,
  },
  exportBtnText: {
    fontSize: 13,
    fontFamily: "Rubik_600SemiBold",
    color: Colors.primary,
  },
  rangeSelector: {
    flexDirection: "row",
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 4,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 2,
  },
  rangeBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: "center",
    borderRadius: 10,
  },
  rangeBtnActive: {
    backgroundColor: Colors.primary,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3,
  },
  rangeBtnText: {
    fontSize: 13,
    fontFamily: "Rubik_600SemiBold",
    color: Colors.textTertiary,
  },
  rangeBtnTextActive: {
    color: "#fff",
  },
  chartCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 16,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 10,
    elevation: 3,
    minHeight: 220,
  },
  chartLegend: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 16,
    marginTop: 12,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  legendLine: {
    width: 20,
    height: 2.5,
    borderRadius: 2,
  },
  legendLineDash: {
    width: 20,
    height: 0,
    borderTopWidth: 2,
    borderStyle: "dashed",
  },
  legendText: {
    fontSize: 11,
    fontFamily: "Rubik_400Regular",
    color: Colors.textSecondary,
  },
  chartEmpty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
    gap: 8,
  },
  chartEmptyText: {
    fontSize: 15,
    fontFamily: "Rubik_600SemiBold",
    color: Colors.textSecondary,
  },
  chartEmptySub: {
    fontSize: 13,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    textAlign: "center",
  },
  avgCard: {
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
  avgTitle: {
    fontSize: 16,
    fontFamily: "Rubik_700Bold",
    color: Colors.textPrimary,
  },
  avgCount: {
    fontSize: 12,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    marginTop: -8,
  },
  avgRow: {
    flexDirection: "row",
    gap: 10,
  },
  avgItem: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 12,
    padding: 12,
    borderTopWidth: 3,
    alignItems: "center",
  },
  avgVal: {
    fontSize: 26,
    fontFamily: "Rubik_700Bold",
  },
  avgLabel: {
    fontSize: 10,
    fontFamily: "Rubik_500Medium",
    color: Colors.textSecondary,
    textAlign: "center",
  },
  avgUnit: {
    fontSize: 9,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
  },
  refCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 18,
    gap: 10,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 2,
  },
  refTitle: {
    fontSize: 14,
    fontFamily: "Rubik_700Bold",
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  refRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  refDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  refLabel: {
    flex: 1,
    fontSize: 12,
    fontFamily: "Rubik_500Medium",
    color: Colors.textPrimary,
  },
  refRange: {
    fontSize: 11,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: 40,
    gap: 14,
  },
  modalHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    alignSelf: "center",
    marginBottom: 6,
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: "Rubik_700Bold",
    color: Colors.textPrimary,
    textAlign: "center",
  },
  modalSub: {
    fontSize: 13,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    textAlign: "center",
    marginTop: -6,
  },
  nameRow: {
    flexDirection: "row",
    gap: 10,
  },
  nameInput: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    fontFamily: "Rubik_400Regular",
    color: Colors.textPrimary,
  },
  exportRanges: {
    gap: 8,
  },
  exportRangeBtn: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  exportRangeBtnActive: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },
  exportRangeBtnText: {
    fontSize: 14,
    fontFamily: "Rubik_500Medium",
    color: Colors.textSecondary,
    textAlign: "center",
  },
  exportRangeBtnTextActive: {
    color: Colors.primary,
    fontFamily: "Rubik_600SemiBold",
  },
  exportConfirmBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 15,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  exportConfirmText: {
    color: "#fff",
    fontSize: 15,
    fontFamily: "Rubik_600SemiBold",
  },
  cancelBtn: {
    alignItems: "center",
    paddingVertical: 10,
  },
  cancelBtnText: {
    fontSize: 14,
    fontFamily: "Rubik_500Medium",
    color: Colors.textTertiary,
  },
});
