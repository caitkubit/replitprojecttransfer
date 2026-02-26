import React, { useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  Platform,
  Modal,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import DateTimePicker from "@react-native-community/datetimepicker";
import * as Haptics from "expo-haptics";
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming } from "react-native-reanimated";
import Colors from "@/constants/colors";
import { useReadings, getBPCategory, getCategoryLabel, Reading } from "@/context/readings";

const CATEGORY_COLORS: Record<string, { bg: string; text: string }> = {
  normal: { bg: Colors.normalBg, text: Colors.normal },
  elevated: { bg: Colors.elevatedBg, text: Colors.elevated },
  high1: { bg: "#FFF3E0", text: "#E65100" },
  high2: { bg: Colors.highBg, text: Colors.high },
  crisis: { bg: Colors.crisisBg, text: Colors.crisis },
};

function formatDate(date: Date): string {
  return date.toISOString().split("T")[0];
}

function formatDisplayDate(dateStr: string): string {
  const date = new Date(dateStr + "T12:00:00");
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (formatDate(today) === dateStr) return "Today";
  if (formatDate(yesterday) === dateStr) return "Yesterday";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function NumberInput({
  label,
  value,
  onChange,
  color,
  unit,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  color: string;
  unit: string;
}) {
  return (
    <View style={[styles.inputCard, { borderTopColor: color }]}>
      <Text style={[styles.inputLabel, { color }]}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={[styles.numberInput, { color: Colors.textPrimary }]}
          value={value}
          onChangeText={(t) => onChange(t.replace(/[^0-9]/g, "").slice(0, 3))}
          keyboardType="number-pad"
          maxLength={3}
          placeholder="---"
          placeholderTextColor={Colors.textTertiary}
          returnKeyType="done"
        />
        <Text style={styles.unitText}>{unit}</Text>
      </View>
    </View>
  );
}

function ReadingRow({ reading, onDelete }: { reading: Reading; onDelete: () => void }) {
  const cat = getBPCategory(reading.systolic, reading.diastolic);
  const catColors = CATEGORY_COLORS[cat];
  return (
    <View style={styles.readingRow}>
      <View style={styles.readingDate}>
        <Text style={styles.readingDateText}>{formatDisplayDate(reading.date)}</Text>
        <View style={[styles.categoryBadge, { backgroundColor: catColors.bg }]}>
          <Text style={[styles.categoryText, { color: catColors.text }]}>{getCategoryLabel(cat)}</Text>
        </View>
      </View>
      <View style={styles.readingValues}>
        <View style={styles.readingValGroup}>
          <Text style={[styles.readingVal, { color: Colors.systolic }]}>{reading.systolic}</Text>
          <Text style={styles.readingValLabel}>sys</Text>
        </View>
        <Text style={styles.readingSep}>/</Text>
        <View style={styles.readingValGroup}>
          <Text style={[styles.readingVal, { color: Colors.diastolic }]}>{reading.diastolic}</Text>
          <Text style={styles.readingValLabel}>dia</Text>
        </View>
        <View style={[styles.readingValGroup, { marginLeft: 12 }]}>
          <Text style={[styles.readingVal, { color: Colors.pulse }]}>{reading.pulse}</Text>
          <Text style={styles.readingValLabel}>bpm</Text>
        </View>
      </View>
      <Pressable onPress={onDelete} hitSlop={8} style={styles.deleteBtn}>
        <Ionicons name="trash-outline" size={16} color={Colors.textTertiary} />
      </Pressable>
    </View>
  );
}

export default function LogScreen() {
  const insets = useSafeAreaInsets();
  const { readings, addReading, deleteReading, isLoading } = useReadings();
  const [systolic, setSystolic] = useState("");
  const [diastolic, setDiastolic] = useState("");
  const [pulse, setPulse] = useState("");
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const canSave = systolic.length > 0 && diastolic.length > 0 && pulse.length > 0;

  const handleSave = useCallback(async () => {
    if (!canSave) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    scale.value = withSpring(0.95, {}, () => { scale.value = withSpring(1); });
    setSaving(true);
    await addReading({
      date: formatDate(selectedDate),
      systolic: parseInt(systolic, 10),
      diastolic: parseInt(diastolic, 10),
      pulse: parseInt(pulse, 10),
    });
    setSystolic("");
    setDiastolic("");
    setPulse("");
    setSelectedDate(new Date());
    setSaving(false);
  }, [canSave, systolic, diastolic, pulse, selectedDate, addReading, scale]);

  const handleDelete = useCallback((id: string) => {
    Alert.alert("Delete Reading", "Remove this reading?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          deleteReading(id);
        },
      },
    ]);
  }, [deleteReading]);

  const topPad = Platform.OS === "web" ? 67 : insets.top;
  const botPad = Platform.OS === "web" ? 34 : 0;

  return (
    <ScrollView
      style={[styles.container, { paddingTop: topPad }]}
      contentContainerStyle={[styles.content, { paddingBottom: botPad + 120, flexGrow: 1, justifyContent: "center" }]}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Ionicons name="heart" size={26} color={Colors.systolic} />
        <Text style={styles.headerTitle}>Blood Pressure</Text>
      </View>

      <Pressable style={styles.datePicker} onPress={() => setShowDatePicker(true)}>
        <Ionicons name="calendar-outline" size={18} color={Colors.primary} />
        <Text style={styles.dateText}>{formatDisplayDate(formatDate(selectedDate))}</Text>
        <Ionicons name="chevron-down" size={16} color={Colors.textTertiary} />
      </Pressable>

      {Platform.OS === "ios" && showDatePicker && (
        <Modal transparent animationType="slide" onRequestClose={() => setShowDatePicker(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowDatePicker(false)}>
            <View style={styles.dateSheet}>
              <View style={styles.dateSheetHeader}>
                <Text style={styles.dateSheetTitle}>Select Date</Text>
                <Pressable onPress={() => setShowDatePicker(false)}>
                  <Text style={styles.dateSheetDone}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={selectedDate}
                mode="date"
                display="spinner"
                maximumDate={new Date()}
                onChange={(_, date) => date && setSelectedDate(date)}
              />
            </View>
          </Pressable>
        </Modal>
      )}

      {Platform.OS === "android" && showDatePicker && (
        <DateTimePicker
          value={selectedDate}
          mode="date"
          display="default"
          maximumDate={new Date()}
          onChange={(_, date) => {
            setShowDatePicker(false);
            if (date) setSelectedDate(date);
          }}
        />
      )}

      {Platform.OS === "web" && showDatePicker && (
        <Modal transparent animationType="fade" onRequestClose={() => setShowDatePicker(false)}>
          <Pressable style={styles.modalOverlay} onPress={() => setShowDatePicker(false)}>
            <View style={styles.dateSheet}>
              <View style={styles.dateSheetHeader}>
                <Text style={styles.dateSheetTitle}>Select Date</Text>
                <Pressable onPress={() => setShowDatePicker(false)}>
                  <Text style={styles.dateSheetDone}>Done</Text>
                </Pressable>
              </View>
              <DateTimePicker
                value={selectedDate}
                mode="date"
                display="spinner"
                maximumDate={new Date()}
                onChange={(_, date) => date && setSelectedDate(date)}
              />
            </View>
          </Pressable>
        </Modal>
      )}

      <View style={styles.inputRow3}>
        <NumberInput
          label="Systolic"
          value={systolic}
          onChange={setSystolic}
          color={Colors.systolic}
          unit="mmHg"
        />
        <NumberInput
          label="Diastolic"
          value={diastolic}
          onChange={setDiastolic}
          color={Colors.diastolic}
          unit="mmHg"
        />
        <NumberInput
          label="Pulse"
          value={pulse}
          onChange={setPulse}
          color={Colors.pulse}
          unit="bpm"
        />
      </View>

      {systolic && diastolic && (
        <View style={styles.previewBadge}>
          {(() => {
            const sys = parseInt(systolic, 10);
            const dia = parseInt(diastolic, 10);
            if (!isNaN(sys) && !isNaN(dia)) {
              const cat = getBPCategory(sys, dia);
              const catColors = CATEGORY_COLORS[cat];
              return (
                <View style={[styles.previewInner, { backgroundColor: catColors.bg }]}>
                  <Ionicons name="information-circle" size={14} color={catColors.text} />
                  <Text style={[styles.previewText, { color: catColors.text }]}>
                    {getCategoryLabel(cat)}
                  </Text>
                </View>
              );
            }
            return null;
          })()}
        </View>
      )}

      <Animated.View style={animStyle}>
        <Pressable
          style={[styles.saveBtn, !canSave && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={!canSave || saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
              <Text style={styles.saveBtnText}>Save Reading</Text>
            </>
          )}
        </Pressable>
      </Animated.View>

      {readings.length > 0 && (
        <View style={styles.recentSection}>
          <Text style={styles.sectionTitle}>Recent</Text>
          {readings.slice(0, 1).map((r) => (
            <ReadingRow key={r.id} reading={r} onDelete={() => handleDelete(r.id)} />
          ))}
        </View>
      )}

      {!isLoading && readings.length === 0 && (
        <View style={styles.emptyState}>
          <Ionicons name="heart-outline" size={48} color={Colors.textTertiary} />
          <Text style={styles.emptyTitle}>No readings yet</Text>
          <Text style={styles.emptyText}>Log your first blood pressure reading above</Text>
        </View>
      )}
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
  datePicker: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.card,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 2,
  },
  dateText: {
    flex: 1,
    fontSize: 15,
    fontFamily: "Rubik_500Medium",
    color: Colors.textPrimary,
  },
  inputRow3: {
    flexDirection: "row",
    gap: 10,
  },
  inputCard: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    borderTopWidth: 3,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 2,
  },
  inputLabel: {
    fontSize: 11,
    fontFamily: "Rubik_600SemiBold",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 2,
  },
  numberInput: {
    fontSize: 32,
    fontFamily: "Rubik_700Bold",
    minWidth: 60,
    padding: 0,
  },
  unitText: {
    fontSize: 10,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    marginBottom: 2,
  },
  previewBadge: {
    alignItems: "flex-start",
  },
  previewInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  previewText: {
    fontSize: 13,
    fontFamily: "Rubik_600SemiBold",
  },
  saveBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 16,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 4,
  },
  saveBtnDisabled: {
    opacity: 0.45,
    shadowOpacity: 0,
  },
  saveBtnText: {
    color: "#fff",
    fontSize: 16,
    fontFamily: "Rubik_600SemiBold",
  },
  recentSection: {
    gap: 8,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 18,
    fontFamily: "Rubik_700Bold",
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  readingRow: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 1,
    shadowRadius: 4,
    elevation: 1,
  },
  readingDate: {
    flex: 1,
    gap: 4,
  },
  readingDateText: {
    fontSize: 13,
    fontFamily: "Rubik_500Medium",
    color: Colors.textSecondary,
  },
  categoryBadge: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  categoryText: {
    fontSize: 10,
    fontFamily: "Rubik_600SemiBold",
  },
  readingValues: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  readingValGroup: {
    alignItems: "center",
  },
  readingVal: {
    fontSize: 20,
    fontFamily: "Rubik_700Bold",
  },
  readingValLabel: {
    fontSize: 9,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    textTransform: "uppercase",
  },
  readingSep: {
    fontSize: 20,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    marginHorizontal: 2,
  },
  deleteBtn: {
    padding: 4,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 40,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: "Rubik_600SemiBold",
    color: Colors.textSecondary,
  },
  emptyText: {
    fontSize: 14,
    fontFamily: "Rubik_400Regular",
    color: Colors.textTertiary,
    textAlign: "center",
    paddingHorizontal: 20,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "flex-end",
  },
  dateSheet: {
    backgroundColor: Colors.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 40,
  },
  dateSheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  dateSheetTitle: {
    fontSize: 16,
    fontFamily: "Rubik_600SemiBold",
    color: Colors.textPrimary,
  },
  dateSheetDone: {
    fontSize: 16,
    fontFamily: "Rubik_600SemiBold",
    color: Colors.primary,
  },
});
