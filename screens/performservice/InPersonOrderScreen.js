import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import ScreenHeaders from '../../components/ScreenHeaders';
import api from '../../services/Api';
import NewStyles from '../../styles/NewStyles';
import { spacing } from '../../theme/Spacing';
import { showToastOrAlert } from '../../helpers/Common';

const uuid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const n = Math.floor(Math.random() * 16); return (c === 'x' ? n : ((n & 3) | 8)).toString(16); });
const digits = value => String(value).replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[,٬\s]/g, '');

export default function InPersonOrderScreen({ navigation }) {
  const { t } = useTranslation(); const [busy, setBusy] = useState(false);
  const [customer, setCustomer] = useState({ name: '', last_name: '', phone: '', city_code: '', region_code: '' });
  const [categories, setCategories] = useState([]), [category, setCategory] = useState(null);
  const [items, setItems] = useState([{ kind: 'service', description: '', quantity: '1', unit_price: '' }]);
  const attempt = useRef(null), sending = useRef(false);
  useEffect(() => { let active = true; api.get('/categories').then(response => { if (active) setCategories(Array.isArray(response.data) ? response.data : response.data?.data || []); }).catch(() => showToastOrAlert(t('دریافت دسته‌بندی‌ها انجام نشد.'))); return () => { active = false; }; }, [t]);
  const editItem = (index, field, value) => setItems(previous => previous.map((item, i) => i === index ? { ...item, [field]: value } : item));
  const submit = async () => {
    if (sending.current) return;
    const payload = { ...customer, phone: digits(customer.phone), city_code: digits(customer.city_code), region_code: digits(customer.region_code), category_id: category,
      items: items.map(item => ({ ...item, quantity: Number(digits(item.quantity)), unit_price: Number(digits(item.unit_price)) })) };
    if (!payload.name.trim() || !/^09\d{9}$/.test(payload.phone) || !/^\d{2}$/.test(payload.city_code) || !/^\d{2}$/.test(payload.region_code) || !category || payload.items.some(item => !item.description.trim() || !Number.isSafeInteger(item.quantity) || item.quantity < 1 || !Number.isSafeInteger(item.unit_price) || item.unit_price < 1)) { showToastOrAlert(t('مشخصات مراجعه‌کننده، دسته و ردیف‌های سفارش را کامل کنید.')); return; }
    const fingerprint = JSON.stringify(payload);
    if (!attempt.current || attempt.current.fingerprint !== fingerprint) attempt.current = { fingerprint, id: uuid() };
    sending.current = true; setBusy(true);
    try {
      const result = await api.post('/technician/in-person-orders', { ...payload, request_uuid: attempt.current.id });
      navigation.replace('OrderSettlementScreen', { orderId: result.data.order_id });
    } catch (error) { showToastOrAlert(Object.values(error.response?.data?.errors || {}).flat().join('\n') || error.response?.data?.message || t('ثبت سفارش انجام نشد؛ دوباره تلاش کنید.')); }
    finally { sending.current = false; setBusy(false); }
  };
  const button = (label, onPress) => <Pressable disabled={busy} accessibilityRole="button" onPress={onPress} style={{ padding: spacing.md }}><Text style={NewStyles.title4}>{label}</Text></Pressable>;
  const field = (label, value, onChangeText, numeric = false) => <View><Text style={NewStyles.title4}>{label}</Text><TextInput accessibilityLabel={label} editable={!busy} value={value} onChangeText={onChangeText} keyboardType={numeric ? 'numeric' : 'default'} style={[NewStyles.textInput, NewStyles.text10]} /></View>;
  return <SafeAreaView style={NewStyles.container}><ScreenHeaders title={t('ثبت سفارش مراجعه‌کنندهٔ داخل شرکت')} /><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.huge * 2 }}>
    {Object.entries({ name: t('نام'), last_name: t('نام خانوادگی'), phone: t('شماره موبایل'), city_code: t('کد دو رقمی شهر طبق فرمول'), region_code: t('کد دو رقمی منطقه') }).map(([key, label]) => <React.Fragment key={key}>{field(label, customer[key], value => setCustomer(previous => ({ ...previous, [key]: value })), ['phone', 'city_code', 'region_code'].includes(key))}</React.Fragment>)}
    <Text style={NewStyles.title4}>{t('دسته‌بندی سفارش')}</Text>
    {categories.map(item => <React.Fragment key={item.id}>{button((category === item.id ? '✓ ' : '') + item.title, () => setCategory(item.id))}</React.Fragment>)}
    {items.map((item, index) => <View key={index} style={{ paddingVertical: spacing.lg }}>
      <Text style={NewStyles.title4}>{t('ردیف')} {index + 1}</Text>
      {button((item.kind === 'service' ? '✓ ' : '') + t('خدمات'), () => editItem(index, 'kind', 'service'))}
      {button((item.kind === 'goods' ? '✓ ' : '') + t('کالا'), () => editItem(index, 'kind', 'goods'))}
      {field(t('شرح خدمات / مشخصات کالا'), item.description, value => editItem(index, 'description', value))}
      {field(t('تعداد'), item.quantity, value => editItem(index, 'quantity', value), true)}
      {field(t('قیمت واحد به تومان'), item.unit_price, value => editItem(index, 'unit_price', value), true)}
      {items.length > 1 && button(t('حذف ردیف'), () => setItems(previous => previous.filter((_, i) => i !== index)))}
    </View>)}
    {button(t('افزودن ردیف'), () => setItems(previous => [...previous, { kind: 'service', description: '', quantity: '1', unit_price: '' }]))}
    {busy ? <ActivityIndicator /> : button(t('ثبت سفارش و ادامه به دریافت / تسویه'), submit)}
  </ScrollView></SafeAreaView>;
}
