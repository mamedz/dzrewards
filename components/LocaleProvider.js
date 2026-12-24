"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

const LocaleContext = createContext({
  locale: "ar",
  setLocale: () => {},
  t: (value) => value,
});

const fr = {
  "الرئيسية": "Accueil",
  "العروض والمهام": "Offres et missions",
  "العروض": "Offres",
  "المحفظة": "Portefeuille",
  "السحب": "Retraits",
  "الإحالات": "Parrainage",
  "لوحة التحكم": "Tableau de bord",
  "الملف الشخصي": "Profil",
  "غرفة المجتمع": "Salon communautaire",
  "من نحن": "À propos",
  "اتصل بنا": "Contact",
  "تسجيل الدخول": "Connexion",
  "تسجيل الخروج": "Déconnexion",
  "إنشاء حساب جديد": "Créer un compte",
  "القائمة الرئيسية": "Menu principal",
  "رصيدك": "Votre solde",
  "نقطة": "points",
  "مرحباً بك في DZ Rewards": "Bienvenue sur DZ Rewards",
  "إدارة الحساب": "Gestion du compte",
  "ملفي الشخصي": "Mon profil",
  "المعلومات الشخصية": "Informations personnelles",
  "الاسم الكامل": "Nom complet",
  "اسم المستخدم": "Nom d’utilisateur",
  "رقم الهاتف": "Téléphone",
  "اختياري": "facultatif",
  "حفظ التغييرات": "Enregistrer les modifications",
  "جارٍ الحفظ...": "Enregistrement…",
  "حساب مسجل": "Compte actif",
  "الدردشة العامة": "Discussion publique",
  "آخر 100 رسالة · تحديث تلقائي": "100 derniers messages · actualisation automatique",
  "كن أول من يرسل رسالة": "Soyez le premier à écrire",
  "ابدأ الحديث مع مجتمع DZ Rewards.": "Lancez la conversation avec la communauté DZ Rewards.",
  "اكتب رسالتك هنا...": "Écrivez votre message…",
  "إرسال الرسالة": "Envoyer",
  "جارٍ الإرسال...": "Envoi…",
  "لوحة المستخدم": "Espace membre",
  "مرحباً": "Bienvenue",
  "بك": "à vous",
  "تابع رصيدك واكتشف فرص المكافآت.": "Suivez votre solde et découvrez les récompenses.",
  "الرصيد القابل للسحب": "Solde disponible",
  "عدد العمليات": "Nombre d’opérations",
  "إجمالي معاملات المحفظة.": "Total des transactions du portefeuille.",
  "النقاط الحقيقية المتاحة للسحب بعد خصم الحجوزات.": "Points disponibles après déduction des réservations.",
  "لديك أيضاً": "Vous avez également",
  "نقطة تجريبية غير قابلة للسحب.": "points de test non retirables.",
  "العروض والمكافآت": "Offres et récompenses",
  "اكتشف الألعاب والاستطلاعات والمهام المتاحة.": "Découvrez les jeux, sondages et missions disponibles.",
  "استكشاف العروض": "Découvrir les offres",
  "محفظتي": "Mon portefeuille",
  "تابع رصيدك وسجل معاملاتك.": "Suivez votre solde et vos transactions.",
  "فتح المحفظة": "Ouvrir le portefeuille",
  "تواصل مع أعضاء DZ Rewards في دردشة عامة.": "Discutez avec les membres de DZ Rewards.",
  "دخول الدردشة": "Ouvrir le chat",
  "حدّث اسمك وبيانات التواصل.": "Mettez à jour votre nom et vos coordonnées.",
  "سجل النقاط": "Historique des points",
  "لا توجد معاملات حتى الآن.": "Aucune transaction pour le moment.",
  "عملية محفظة": "Transaction du portefeuille",
  "لوحة الإدارة": "Administration",
  "فتح لوحة الإدارة": "Ouvrir l’administration",
  "منصة المكافآت الجزائرية": "Plateforme algérienne de récompenses",
  "سياسة الخصوصية": "Confidentialité",
  "شروط الاستخدام": "Conditions d’utilisation",
  "الخصوصية": "Confidentialité",
  "الشروط": "Conditions",
  "أنت": "Vous",
  "يرجى احترام الأعضاء وعدم مشاركة معلوماتك السرية أو بيانات الدفع في الدردشة.": "Respectez les membres et ne partagez pas d’informations confidentielles ni de données de paiement.",
  "الصورة الشخصية": "Photo de profil",
  "جارٍ رفع الصورة...": "Téléversement de la photo…",
  "JPG أو PNG أو WEBP · 3MB كحد أقصى": "JPG, PNG ou WEBP · 3 Mo maximum",
  "تعذر تحميل الدردشة. تأكد من تطبيق تحديث قاعدة البيانات.": "Impossible de charger le chat. Vérifiez la mise à jour de la base de données.",
  "لم يتم إرسال الرسالة. حاول مجدداً.": "Message non envoyé. Réessayez.",
  "الرسالة طويلة جداً. الحد الأقصى 1000 حرف.": "Message trop long. Limite : 1000 caractères.",
  "أدخل رقم هاتفك": "Saisissez votre numéro de téléphone",
  "تم حفظ بياناتك بنجاح.": "Vos informations ont été enregistrées.",
  "اسم المستخدم محجوز بالفعل. اختر اسماً آخر.": "Ce nom d’utilisateur est déjà pris.",
};

const en = {
  "الرئيسية": "Home",
  "العروض والمهام": "Offers & Tasks",
  "العروض": "Offers",
  "المحفظة": "Wallet",
  "السحب": "Withdrawals",
  "الإحالات": "Referrals",
  "لوحة التحكم": "Dashboard",
  "الملف الشخصي": "Profile",
  "غرفة المجتمع": "Community Chat",
  "من نحن": "About",
  "اتصل بنا": "Contact",
  "تسجيل الدخول": "Log in",
  "تسجيل الخروج": "Log out",
  "إنشاء حساب جديد": "Create account",
  "القائمة الرئيسية": "Main menu",
  "رصيدك": "Your balance",
  "نقطة": "points",
  "مرحباً بك في DZ Rewards": "Welcome to DZ Rewards",
  "إدارة الحساب": "Account settings",
  "ملفي الشخصي": "My profile",
  "المعلومات الشخصية": "Personal information",
  "الاسم الكامل": "Full name",
  "اسم المستخدم": "Username",
  "رقم الهاتف": "Phone number",
  "اختياري": "optional",
  "حفظ التغييرات": "Save changes",
  "جارٍ الحفظ...": "Saving…",
  "حساب مسجل": "Registered account",
  "الدردشة العامة": "Public chat",
  "آخر 100 رسالة · تحديث تلقائي": "Latest 100 messages · auto-refresh",
  "كن أول من يرسل رسالة": "Be the first to send a message",
  "ابدأ الحديث مع مجتمع DZ Rewards.": "Start a conversation with the DZ Rewards community.",
  "اكتب رسالتك هنا...": "Write your message…",
  "إرسال الرسالة": "Send message",
  "جارٍ الإرسال...": "Sending…",
  "لوحة المستخدم": "Member dashboard",
  "مرحباً": "Welcome",
  "بك": "there",
  "تابع رصيدك واكتشف فرص المكافآت.": "Track your balance and discover reward opportunities.",
  "الرصيد القابل للسحب": "Available balance",
  "عدد العمليات": "Transactions",
  "إجمالي معاملات المحفظة.": "Total wallet transactions.",
  "النقاط الحقيقية المتاحة للسحب بعد خصم الحجوزات.": "Real points available after holds are deducted.",
  "لديك أيضاً": "You also have",
  "نقطة تجريبية غير قابلة للسحب.": "non-withdrawable test points.",
  "العروض والمكافآت": "Offers & Rewards",
  "اكتشف الألعاب والاستطلاعات والمهام المتاحة.": "Discover available games, surveys, and tasks.",
  "استكشاف العروض": "Explore offers",
  "محفظتي": "My wallet",
  "تابع رصيدك وسجل معاملاتك.": "Track your balance and transactions.",
  "فتح المحفظة": "Open wallet",
  "تواصل مع أعضاء DZ Rewards في دردشة عامة.": "Chat with DZ Rewards members in a public room.",
  "دخول الدردشة": "Open chat",
  "حدّث اسمك وبيانات التواصل.": "Update your name and contact details.",
  "سجل النقاط": "Points history",
  "لا توجد معاملات حتى الآن.": "No transactions yet.",
  "عملية محفظة": "Wallet transaction",
  "لوحة الإدارة": "Admin panel",
  "فتح لوحة الإدارة": "Open admin panel",
  "منصة المكافآت الجزائرية": "Algerian rewards platform",
  "سياسة الخصوصية": "Privacy policy",
  "شروط الاستخدام": "Terms of use",
  "الخصوصية": "Privacy",
  "الشروط": "Terms",
  "أنت": "You",
  "يرجى احترام الأعضاء وعدم مشاركة معلوماتك السرية أو بيانات الدفع في الدردشة.": "Respect members and never share confidential or payment information in chat.",
  "الصورة الشخصية": "Profile photo",
  "جارٍ رفع الصورة...": "Uploading photo…",
  "JPG أو PNG أو WEBP · 3MB كحد أقصى": "JPG, PNG, or WEBP · 3MB maximum",
  "تعذر تحميل الدردشة. تأكد من تطبيق تحديث قاعدة البيانات.": "Unable to load chat. Make sure the database migration has been applied.",
  "لم يتم إرسال الرسالة. حاول مجدداً.": "Message not sent. Please try again.",
  "الرسالة طويلة جداً. الحد الأقصى 1000 حرف.": "Message is too long. Maximum 1000 characters.",
  "أدخل رقم هاتفك": "Enter your phone number",
  "تم حفظ بياناتك بنجاح.": "Your information was saved successfully.",
  "اسم المستخدم محجوز بالفعل. اختر اسماً آخر.": "That username is already taken.",
};

const dictionaries = { fr, en };

export function LocaleProvider({ children }) {
  const [locale, setLocaleState] = useState("ar");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("dzr-locale");
      if (saved === "ar" || saved === "fr" || saved === "en") {
        setLocaleState(saved);
      }
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    document.body.dir = locale === "ar" ? "rtl" : "ltr";
    document.body.classList.toggle("locale-ltr", locale !== "ar");
  }, [locale]);

  function setLocale(next) {
    if (next !== "ar" && next !== "fr" && next !== "en") return;
    try {
      localStorage.setItem("dzr-locale", next);
    } catch {}
    setLocaleState(next);
  }

  const value = useMemo(() => ({
    locale,
    setLocale,
    t: (source) => (dictionaries[locale] && dictionaries[locale][source]) || source,
  }), [locale]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}
