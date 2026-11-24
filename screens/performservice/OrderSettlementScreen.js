import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import * as ImagePicker from 'expo-image-picker';
import ScreenHeaders from '../../components/ScreenHeaders';
import api from '../../services/Api';
import useRealtimeRefresh from '../../hooks/useRealtimeRefresh';
import NewStyles from '../../styles/NewStyles';
import { showToastOrAlert } from '../../helpers/Common';
import { colors } from '../../theme/Color';
import { spacing } from '../../theme/Spacing';

const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const n = Math.floor(Math.random() * 16); return (c === 'x' ? n : ((n & 3) | 8)).toString(16); });
const digits = value => String(value).replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[,٬\s]/g, '');

export default function OrderSettlementScreen({ route }) {
  const { t } = useTranslation(); const orderId = route.params?.orderId;
  const [summary, setSummary] = useState(null), [busy, setBusy] = useState(false);
  const [method, setMethod] = useState('cash'), [amount, setAmount] = useState('');
  const [target, setTarget] = useState('technician'), [description, setDescription] = useState(''), [reference, setReference] = useState(''), [image, setImage] = useState(null);
  const attempt = useRef(null), sending = useRef(false);
  const load = useCallback(async () => {
    if (!orderId) return;
    try { setSummary((await api.get(`/technician/orders/${orderId}/settlement`)).data.data); }
    catch (error) { showToastOrAlert(error.response?.data?.message || t('دریافت اطلاعات تسویه انجام نشد.')); }
  }, [orderId, t]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useRealtimeRefresh(['orders', 'wallet'], load);
  const selectImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { showToastOrAlert(t('اجازهٔ دسترسی به تصاویر لازم است.')); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!result.canceled && result.assets?.[0]) {
      if (result.assets[0].fileSize > 5 * 1024 * 1024) { showToastOrAlert(t('حجم تصویر رسید باید کمتر از ۵ مگابایت باشد.')); return; }
      setImage(result.assets[0]);
    }
  };
  const submit = async () => {
    if (sending.current) return;
    const value = Number(digits(amount));
    if (!Number.isSafeInteger(value) || value < 1 || value > summary.recordable) { showToastOrAlert(t('مبلغ باید از صفر بیشتر و حداکثر برابر ماندهٔ قابل دریافت باشد.')); return; }
    if (method === 'barter' && !description.trim()) { showToastOrAlert(t('نام، مشخصات و ارزش کالای تهاتری را وارد کنید.')); return; }
    const payload = { method, amount: value, collection_target: method === 'card_to_card' ? target : 'technician', item_description: description.trim() || null, reference: reference.trim() || null };
    const fingerprint = JSON.stringify([payload, image?.uri || null]);
    if (!attempt.current || attempt.current.fingerprint !== fingerprint) attempt.current = { fingerprint, id: uuid() };
    sending.current = true; setBusy(true);
    try {
      const form = new FormData(); Object.entries({ ...payload, request_uuid: attempt.current.id }).forEach(([key, value]) => { if (value !== null) form.append(key, String(value)); });
      if (image) {
        const name = image.fileName || 'receipt.jpg', type = image.mimeType || 'image/jpeg';
        if (typeof window !== 'undefined' && /^https?:|^blob:|^data:/.test(image.uri)) form.append('receipt', await (await fetch(image.uri)).blob(), name);
        else form.append('receipt', { uri: image.uri, name, type });
      }
      const response = await api.post(`/technician/orders/${orderId}/settlement/receipts`, form, { headers: { 'Content-Type': 'multipart/form-data' } });
      setSummary(response.data.data); setAmount(''); setDescription(''); setReference(''); setImage(null); attempt.current = null;
      showToastOrAlert(t('دریافت ثبت شد. وضعیت تأیید در همین صفحه نمایش داده می‌شود.'));
    } catch (error) { showToastOrAlert(Object.values(error.response?.data?.errors || {}).flat().join('\n') || error.response?.data?.message || t('ثبت دریافت انجام نشد؛ دوباره تلاش کنید.')); }
    finally { sending.current = false; setBusy(false); }
  };
  const button = (label, onPress, selected = false) => <Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={{ padding: spacing.md, borderWidth: 1, borderColor: selected ? colors.success.color : colors.white.color, marginVertical: spacing.xs }}><Text style={NewStyles.title4}>{label}</Text></Pressable>;
  return <SafeAreaView style={NewStyles.container}><ScreenHeaders title={t('دریافت و تسویه سفارش')} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.huge * 2 }}>
      {!summary ? <ActivityIndicator /> : <>
        <Text style={NewStyles.title4}>{t('مبلغ کل (تومان)')}: {summary.total.toLocaleString('fa-IR')}</Text>
        <Text style={NewStyles.title4}>{t('دریافت تأییدشده')}: {summary.paid.toLocaleString('fa-IR')}</Text>
        <Text style={NewStyles.title4}>{t('منتظر تأیید ادمین')}: {summary.pending.toLocaleString('fa-IR')}</Text>
        <Text style={NewStyles.title4}>{t('ماندهٔ قابل ثبت')}: {summary.recordable.toLocaleString('fa-IR')}</Text>
        {summary.settled_at ? <Text style={NewStyles.title4}>{t('این سفارش کاملاً تسویه شده است.')}</Text> : <>
          {['cash', 'card_to_card', 'barter'].map(key => <React.Fragment key={key}>{button(t({ cash: 'نقدی', card_to_card: 'کارت به کارت', barter: 'تهاتر کالا' }[key]), () => setMethod(key), method === key)}</React.Fragment>)}
          <TextInput accessibilityLabel={t('مبلغ به تومان')} editable={!busy} value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={t('مبلغ / ارزش کالا به تومان')} style={[NewStyles.textInput, NewStyles.text10]} />
          {method === 'card_to_card' && <>{button(t('واریز به حساب شرکت'), () => setTarget('company'), target === 'company')}{button(t('دریافت در حساب تکنسین؛ امانت نزد من'), () => setTarget('technician'), target === 'technician')}</>}
          {method === 'barter' && <TextInput editable={!busy} accessibilityLabel={t('شرح کالای تهاتری')} value={description} onChangeText={setDescription} placeholder={t('نام، برند، مدل و مشخصات کالا')} multiline style={[NewStyles.textInput, NewStyles.text10]} />}
          <TextInput editable={!busy} value={reference} onChangeText={setReference} placeholder={t('شماره پیگیری / توضیح دریافت')} style={[NewStyles.textInput, NewStyles.text10]} />
          {button(t('انتخاب تصویر رسید (اختیاری)'), selectImage)}
          {image && <Image source={{ uri: image.uri }} style={{ width: 140, height: 100 }} resizeMode="contain" />}
          {busy ? <ActivityIndicator /> : button(t('ثبت دریافت'), submit)}
        </>}
        {summary.receipts.map(receipt => <View key={receipt.id} style={{ paddingVertical: spacing.md }}><Text style={NewStyles.title4}>{t({ cash: 'نقدی', card_to_card: 'کارت به کارت', barter: 'تهاتر کالا' }[receipt.method] || receipt.method)} · {receipt.amount.toLocaleString('fa-IR')} · {t({ pending: 'در انتظار تأیید ادمین', approved: 'تأیید شده', rejected: 'رد شده' }[receipt.status])}</Text>{!!receipt.item_description && <Text style={NewStyles.title4}>{receipt.item_description}</Text>}<Text style={NewStyles.title4}>{t({ held: 'امانت در اختیار تکنسین', returned: 'امانت تحویل شرکت شد', none: 'بدون امانت' }[receipt.custody_status])}</Text></View>)}
      </>}
    </ScrollView>
  </SafeAreaView>;
}
