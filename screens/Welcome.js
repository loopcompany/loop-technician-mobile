import { playWithSoundOrMuted, unmuteOnFirstGesture } from '../utils/autoplayWithSound';
import React, { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, Text, useWindowDimensions } from 'react-native';
import { useDispatch } from 'react-redux';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useFooter } from '../contexts/FooterProvider';
import { removeToken, setToken } from '../slices/authSlice';
import { emptyUser, fetchUser } from '../slices/userSlice';
import { fetchContacts } from '../slices/contactSlice';
import { fetchPdfDocs } from '../slices/pdfDocumentSlice';
import { validateToken } from '../services/Api';
import { getHash } from 'react-native-otp-verify';
import { setHashApp } from '../slices/hashAppSlice';

export default function Welcome({ navigation }) {
  const dispatch = useDispatch();
  const insets = useSafeAreaInsets();
  const [logoMuted, setLogoMuted] = useState(false);
  const rootRef=useRef(null);
  const [soundBlocked,setSoundBlocked]=useState(false);
  const { showFooter, hideFooter } = useFooter();
  const [videoDone, setVideoDone] = useState(false);
  const [session, setSession] = useState(null);
  const settled = useRef(false);
  // لوگوموشن رسمی لوپ از مستر ۴K: کادر ۹:۲۱ با فضای ستاره‌دار متحرک در کل صفحه و
  // کلیپ کامل در وسط؛ `cover` روی هر نسبتی فقط از لبه‌های ستاره‌دار می‌برد. روی وبِ
  // افقی `contain` است تا لوگو بریده نشود.
  const { width, height } = useWindowDimensions();
  const landscapeWeb = Platform.OS === 'web' && width > height;
  const player = useVideoPlayer(require('../assets/video/logo-motion-portrait.mp4'), (p) => {
    p.muted = false;
    p.volume = 1;
    p.loop = false;
    // صدای لوگوموشن واضح باشد؛ پخش‌کننده‌های دیگر سکت می‌شوند.
    p.audioMixingMode = 'doNotMix';
  });
  const toggleLogoSound = () => {
    player.muted = !player.muted;
    setLogoMuted(player.muted);
  };

  useEffect(() => {
    let active = true;
    settled.current=false;
    hideFooter();
    dispatch(fetchContacts());
    dispatch(fetchPdfDocs());
    (async () => {
      try {
        const token = await AsyncStorage.getItem('userToken');
        if (!token) { if (active) setSession(false); return; }
        const result = await validateToken();
        if (!active) return;
        if (result.status === 401 || result.status === 403) {
          dispatch(removeToken()); dispatch(emptyUser()); setSession(false); return;
        }
        // A slow/offline server must not destroy a stored session.
        dispatch(setToken(token));
        dispatch(fetchUser(token));
        setSession(true);
      } catch { if (active) setSession(false); }
    })();
    const hardTimer = setTimeout(() => {
      if (active) { setVideoDone(true); setSession((value) => value ?? false); }
    }, 25000);
    if (Platform.OS === 'android') {
      getHash().then((hashes) => { if (active) dispatch(setHashApp(hashes)); }).catch(() => {});
    }
    return () => { active = false; settled.current = true; clearTimeout(hardTimer); };
  }, [dispatch, hideFooter]);

  useEffect(() => {
    let fallback;
    let armed = false;
    const done = () => { clearTimeout(fallback); setVideoDone(true); };
    const arm = (ms) => { clearTimeout(fallback); fallback = setTimeout(done, ms); };
    const ended = player.addListener('playToEnd', done);
    const playing = player.addListener('playingChange', ({ isPlaying }) => {
      if (isPlaying && !armed) {
        armed = true;
        arm((Math.max(0, (player.duration || 8) - (player.currentTime || 0)) * 1000) + 1500);
      }
    });
    const status = player.addListener('statusChange', ({ status }) => { if (status === 'error') done(); });
    arm(6000); // Startup failure only; actual playback re-arms for the complete clip.
    if(Platform.OS !== 'web')player.play();
    return () => { clearTimeout(fallback); ended.remove(); playing.remove(); status.remove(); };
  }, [player]);

  useEffect(() => {
    if (!videoDone || session === null || settled.current) return;
    settled.current = true;
    if (session) showFooter();
    navigation.replace(session ? 'FolderScreen' : 'SignInLanding');
  }, [videoDone, session, navigation, showFooter]);

  useEffect(()=>{
    if(Platform.OS !== 'web')return;
    let cancelled=false,timer,unlock=()=>{};
    const start=async()=>{
      if(cancelled)return;
      const video=rootRef.current?.querySelector?.('video');
      if(!video){timer=setTimeout(start,50);return;}
      const result=await playWithSoundOrMuted(video);
      if(!cancelled && result==='muted'){
        setSoundBlocked(true);
        unlock=unmuteOnFirstGesture(window,video,()=>setSoundBlocked(false));
      }
    };
    start();return()=>{cancelled=true;clearTimeout(timer);unlock();};
  },[player]);

  return (
    <View ref={rootRef} style={styles.root}>
      <VideoView player={player} style={styles.video} nativeControls={false} contentFit={landscapeWeb ? 'contain' : 'cover'} />
      {Platform.OS === 'android' && !videoDone && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={logoMuted ? 'پخش صدای لوگوموشن' : 'قطع صدای لوگوموشن'}
          onPress={toggleLogoSound}
          style={[styles.logoSoundButton, { bottom: insets.bottom + 16 }]}
        >
          <Ionicons name={logoMuted ? 'volume-mute' : 'volume-high'} size={22} color="#fff" />
        </Pressable>
      )}
      {soundBlocked && <View pointerEvents="none" style={styles.soundHint}><Text style={{color:"#fff",textAlign:"center"}}>برای پخش صدا صفحه را لمس کنید</Text></View>}
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0d11', overflow: 'hidden' },
  logoSoundButton: {
    position: 'absolute',
    right: 24,
    padding: 12,
    backgroundColor: '#17334f',
    borderRadius: 12,
  },
  soundHint:{position:'absolute',bottom:30,left:20,right:20,padding:10,backgroundColor:'#17334f',borderRadius:10},
  video: { width: '100%', height: '100%' },
});
