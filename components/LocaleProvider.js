"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

const LocaleContext = createContext({ locale: "ar", setLocale: () => {}, t: (value) => value });
const dictionaries = {
  fr: {
    "الرئيسية":"Accueil","العروض والمهام":"Offres et missions","المحفظة":"Portefeuille","السحب":"Retraits","الإحالات":"Parrainage","لوحة التحكم":"Tableau de bord","الملف الشخصي":"Profil","غرفة المجتمع":"Salon communautaire","من نحن":"À propos","اتصل بنا":"Contact","تسجيل الدخول":"Connexion","تسجيل الخروج":"Déconnexion","إنشاء حساب جديد":"Créer un compte","القائمة الرئيسية":"Menu principal","رصيدك":"Votre solde","نقطة":"points","مرحباً بك في DZ Rewards":"Bienvenue sur DZ Rewards","إدارة الحساب":"Gestion du compte","ملفي الشخصي":"Mon profil","تحكم في بياناتك وتأكد من معلومات حسابك.":"Gérez vos informations personnelles et vérifiez les données de votre compte.","المعرّف الفريد للحساب":"Identifiant unique du compte","نسخ ID":"Copier l’ID","تم النسخ ✓":"Copié ✓","المعلومات الشخصية":"Informations personnelles","اسم المستخدم فريد ولا يمكن أن يستخدمه حساب آخر.":"Le nom d’utilisateur doit être unique.","الاسم الكامل":"Nom complet","اسم المستخدم":"Nom d’utilisateur","رقم الهاتف":"Téléphone","اختياري":"facultatif","حفظ التغييرات":"Enregistrer les modifications","جارٍ الحفظ...":"Enregistrement…","حساب مسجل":"Compte actif","غرفة المجتمع":"Salon communautaire","تواصل مع أعضاء المنصة في غرفة عامة واحدة.":"Échangez avec les membres dans un salon public.","الدردشة العامة":"Discussion publique","آخر 100 رسالة · تحديث تلقائي":"100 derniers messages · actualisation automatique","كن أول من يرسل رسالة":"Soyez le premier à écrire","ابدأ الحديث مع مجتمع DZ Rewards.":"Lancez la conversation avec la communauté DZ Rewards.","اكتب رسالتك هنا...":"Écrivez votre message…","إرسال الرسالة":"Envoyer","جارٍ الإرسال...":"Envoi…","لوحة المستخدم":"Espace membre","مرحباً":"Bienvenue","تابع رصيدك واكتشف فرص المكافآت.":"Suivez votre solde et découvrez les opportunités de récompenses.","الرصيد القابل للسحب":"Solde disponible","عدد العمليات":"Nombre d’opérations","إجمالي معاملات المحفظة.":"Nombre total de transactions du portefeuille.","العروض والمكافآت":"Offres et récompenses","استكشاف العروض":"Découvrir les offres","محفظتي":"Mon portefeuille","فتح المحفظة":"Ouvrir le portefeuille","إدارة الحساب":"Gérer le compte","دخول الدردشة":"Accéder au chat"
  },
  en: {
    "الرئيسية":"Home","العروض والمهام":"Offers & Tasks","المحفظة":"Wallet","السحب":"Withdrawals","الإحالات":"Referrals","لوحة التحكم":"Dashboard","الملف الشخصي":"Profile","غرفة المجتمع":"Community Chat","من نحن":"About","اتصل بنا":"Contact","تسجيل الدخول":"Log in","تسجيل الخروج":"Log out","إنشاء حساب جديد":"Create account","القائمة الرئيسية":"Main menu","رصيدك":"Your balance","نقطة":"points","مرحباً بك في DZ Rewards":"Welcome to DZ Rewards","إدارة الحساب":"Account settings","ملفي الشخصي":"My profile","تحكم في بياناتك وتأكد من معلومات حسابك.":"Manage your details and keep your account information up to date.","المعرّف الفريد للحساب":"Unique account ID","نسخ ID":"Copy ID","تم النسخ ✓":"Copied ✓","المعلومات الشخصية":"Personal information","اسم المستخدم فريد ولا يمكن أن يستخدمه حساب آخر.":"Your username must be unique.","الاسم الكامل":"Full name","اسم المستخدم":"Username","رقم الهاتف":"Phone number","اختياري":"optional","حفظ التغييرات":"Save changes","جارٍ الحفظ...":"Saving…","حساب مسجل":"Registered account","تواصل مع أعضاء المنصة في غرفة عامة واحدة.":"Chat with members in one public room.","الدردشة العامة":"Public chat","آخر 100 رسالة · تحديث تلقائي":"Latest 100 messages · auto-refresh","كن أول من يرسل رسالة":"Be the first to send a message","ابدأ الحديث مع مجتمع DZ Rewards.":"Start a conversation with the DZ Rewards community.","اكتب رسالتك هنا...":"Write your message…","إرسال الرسالة":"Send message","جارٍ الإرسال...":"Sending…","لوحة المستخدم":"Member dashboard","مرحباً":"Welcome","تابع رصيدك واكتشف فرص المكافآت.":"Track your balance and discover reward opportunities.","الرصيد القابل للسحب":"Available balance","عدد العمليات":"Transactions","إجمالي معاملات المحفظة.":"Total wallet transactions.","العروض والمكافآت":"Offers & Rewards","استكشاف العروض":"Explore offers","محفظتي":"My wallet","فتح المحفظة":"Open wallet","إدارة الحساب":"Manage account","دخول الدردشة":"Open chat"
  }
};

export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState("ar");
  useEffect(() => {
    const saved = localStorage.getItem("dzr-locale");
    if (saved === "ar" || saved === "fr" || saved === "en") setLocaleState(saved);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    document.body.dir = locale === "ar" ? "rtl" : "ltr";
    document.body.classList.toggle("locale-ltr", locale !== "ar");
  }, [locale]);
  const setLocale = (next) => {
    if (!["ar", "fr", "en"].includes(next)) return;
    localStorage.setItem("dzr-locale", next);
    setLocaleState(next);
  };
  const value = useMemo(() => ({
    locale, setLocale,
    t: (text) => dictionaries[locale]?.[text] || text
  }), [locale]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}
export const useLocale = () => useContext(LocaleContext);
