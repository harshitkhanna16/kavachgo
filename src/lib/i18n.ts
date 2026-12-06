import type {
  DisruptionType,
  IntentType,
  LanguageCode,
  SpeechLocale,
} from "../types/kavach";

export interface LanguageOption {
  code: LanguageCode;
  nativeLabel: string;
  englishName: string;
  locale: SpeechLocale;
}

export const LANGUAGES: LanguageOption[] = [
  { code: "hi", nativeLabel: "हिन्दी", englishName: "Hindi", locale: "hi-IN" },
  { code: "ta", nativeLabel: "தமிழ்", englishName: "Tamil", locale: "ta-IN" },
  { code: "kn", nativeLabel: "ಕನ್ನಡ", englishName: "Kannada", locale: "kn-IN" },
  { code: "mr", nativeLabel: "मराठी", englishName: "Marathi", locale: "mr-IN" },
  { code: "en", nativeLabel: "English", englishName: "English", locale: "en-IN" },
];

export function getLocaleForLang(code: LanguageCode): SpeechLocale {
  return LANGUAGES.find((l) => l.code === code)?.locale ?? "en-IN";
}

export function getNativeLabel(code: LanguageCode): string {
  return LANGUAGES.find((l) => l.code === code)?.nativeLabel ?? "English";
}

/**
 * Guarantees every voice/mirrored reply stays at most two short sentences,
 * without splitting on dots inside UPI IDs (e.g. ramesh.kumar@okicici) or initials (T. Nagar).
 */
export function clampToTwoSentences(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return "";

  const sentences: string[] = [];
  let start = 0;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch !== "." && ch !== "?" && ch !== "!" && ch !== "।") continue;
    const next = normalized[i + 1];
    const atBoundary = next === undefined || /\s/.test(next);
    if (!atBoundary) continue;

    // Preserve initials like "T. Nagar" or "S. Patil"
    const before = normalized.slice(start, i);
    if (ch === "." && /(?:^|\s)[A-Z]$/.test(before)) continue;

    const chunk = normalized.slice(start, i + 1).trim();
    if (chunk) sentences.push(chunk);
    start = i + 1;
    if (sentences.length >= 2) break;
  }

  if (sentences.length === 0) {
    return normalized;
  }
  if (sentences.length < 2 && start < normalized.length) {
    const tail = normalized.slice(start).trim();
    if (tail) sentences.push(tail);
  }
  return sentences.slice(0, 2).join(" ");
}

export interface UiStrings {
  tapToSpeak: string;
  listening: string;
  repeat: string;
  slowVoice: string;
  typeText: string;
  typePlaceholder: string;
  send: string;
  confirmYes: string;
  cancelNo: string;
  requestCallback: string;
  policyActive: string;
  noPolicy: string;
  triggerLabel: string;
  policyLabel: string;
  amountLabel: string;
  timelineLabel: string;
  stages: {
    Reported: string;
    Verified: string;
    Paid: string;
  };
  welcomeReply: string;
  didNotCatch: string;
  loudEnvironment: string;
  callbackConfirmed: (phone: string) => string;
  cancelledAction: string;
  confirmPayoutPrompt: (params: {
    zone: string;
    disruption: string;
    thresholdText: string;
    amount: number;
  }) => string;
  payoutSentReply: (amount: number, zone: string) => string;
  notQualifiedReply: (reason: string) => string;
  noActivePolicyReply: (weeklyPrice: number, dailyPayout: number) => string;
  offerPlanReply: (weeklyPrice: number, dailyPayout: number) => string;
  planActivatedReply: (weeklyPrice: number, dailyPayout: number) => string;
  explainCoverageReply: (weeklyPrice: number, dailyPayout: number) => string;
  trackClaimReply: (stage: string, amount: number, zone: string) => string;
  noClaimYetReply: string;
  payoutStatusPaidReply: (amount: number, upiId: string) => string;
  clarifyLocationReply: (label: string, opt1: string, opt2: string) => string;
  intentChips: Record<IntentType, string>;
  disruptionNames: Record<DisruptionType, string>;
  formatThreshold: (
    dtype: DisruptionType,
    zoneValue: number | boolean,
    limit: number
  ) => string;
  formatNotQualified: (
    dtype: DisruptionType,
    zoneName: string,
    zoneValue: number | boolean,
    limit: number
  ) => string;
}

const UI_COPY: Record<LanguageCode, UiStrings> = {
  en: {
    tapToSpeak: 'Tap mic or say "Hey Kavach"',
    listening: "Listening... speak now",
    repeat: "Repeat",
    slowVoice: "Slow",
    typeText: "Type",
    typePlaceholder: "Type in English, Hindi, Hinglish, Tamil...",
    send: "Send",
    confirmYes: "Yes, Confirm",
    cancelNo: "No, Cancel",
    requestCallback: "Request Voice Callback",
    policyActive: "Weekly Cover Active",
    noPolicy: "No Active Cover",
    triggerLabel: "Trigger",
    policyLabel: "Policy",
    amountLabel: "Payout",
    timelineLabel: "Claim Timeline",
    stages: { Reported: "Reported", Verified: "Verified", Paid: "Paid" },
    welcomeReply:
      'Tap the mic or say "Hey Kavach" to check weather payout, buy ₹29 cover, or track your claim.',
    didNotCatch: "Sorry, I didn't catch that. Please say it again.",
    loudEnvironment:
      "It sounds noisy there. Move to a quieter spot, tap a button below, or request a callback.",
    callbackConfirmed: (phone) =>
      `Callback scheduled for ${phone}. We will call you in 2 minutes.`,
    cancelledAction: "Okay, cancelled. Tap the mic whenever you need help.",
    confirmPayoutPrompt: ({ zone, thresholdText, amount }) =>
      `Yes, ${zone} crossed the ${thresholdText} limit today. Say yes or tap to send ₹${amount} to your UPI?`,
    payoutSentReply: (amount) =>
      `Done, ₹${amount} is being sent to your UPI now. No forms or photos needed.`,
    notQualifiedReply: (reason) =>
      `${reason}. You can check another area or view all covered rules below.`,
    noActivePolicyReply: (weeklyPrice, dailyPayout) =>
      `You do not have an active weekly cover right now. Say yes to start the ₹${weeklyPrice} per week plan for ₹${dailyPayout} daily payout.`,
    offerPlanReply: (weeklyPrice, dailyPayout) =>
      `Kavach Weekly costs ₹${weeklyPrice} per week and pays ₹${dailyPayout} per disrupted day for heavy rain, heat, bad air, strike, or road blocks. Say yes to confirm ₹${weeklyPrice} per week?`,
    planActivatedReply: (weeklyPrice, dailyPayout) =>
      `Done, your ₹${weeklyPrice} weekly cover is now active. You get ₹${dailyPayout} automatically to UPI on disrupted days.`,
    explainCoverageReply: (weeklyPrice, dailyPayout) =>
      `For ₹${weeklyPrice} a week, you get ₹${dailyPayout} per day when rain crosses 30 mm, heat hits 43°C, AQI hits 400, or a strike blocks roads. Payouts go straight to UPI with zero forms.`,
    trackClaimReply: (stage, amount, zone) =>
      `Your ₹${amount} claim for ${zone} is currently ${stage}. Money goes directly to your linked UPI.`,
    noClaimYetReply:
      "You have no claims today yet. Ask if heavy rain or heat in your area qualifies for a payout.",
    payoutStatusPaidReply: (amount, upiId) =>
      `₹${amount} has been paid to ${upiId}. Tap Repeat to hear this again.`,
    clarifyLocationReply: (label, opt1, opt2) =>
      `Did you mean ${opt1} or ${opt2} for ${label}? Please say or tap your choice.`,
    intentChips: {
      check_eligibility: "Check eligibility",
      buy_plan: "Buy ₹29/wk plan",
      report_disruption: "Report rain/block",
      track_claim: "Track my claim",
      explain_coverage: "Explain coverage",
      payout_status: "Payout status",
      confirm_yes: "Yes, confirm",
      confirm_no: "No, cancel",
      unknown: "Help",
    },
    disruptionNames: {
      rain: "Heavy rain",
      heat: "Extreme heat",
      aqi: "Severe AQI",
      strike: "Zone strike",
      road_closure: "Road closure",
    },
    formatThreshold: (dtype, val, limit) => {
      if (dtype === "rain") return `rain (${val} mm/hr, limit ${limit})`;
      if (dtype === "heat") return `heat (${val}°C, limit ${limit}°C)`;
      if (dtype === "aqi") return `AQI (${val}, limit ${limit})`;
      if (dtype === "strike") return "strike alert";
      return "road closure";
    },
    formatNotQualified: (dtype, zoneName, val, limit) => {
      if (dtype === "rain")
        return `Rain in ${zoneName} is ${val} mm/hr, below the ${limit} mm/hr limit.`;
      if (dtype === "heat")
        return `Heat in ${zoneName} is ${val}°C, below the ${limit}°C limit.`;
      if (dtype === "aqi")
        return `Air quality in ${zoneName} is AQI ${val}, below the ${limit} limit.`;
      if (dtype === "strike")
        return `No verified strike is active in ${zoneName} right now.`;
      return `No major road closure is flagged in ${zoneName} right now.`;
    },
  },
  hi: {
    tapToSpeak: 'माइक दबाएं या बोलें "हे कवच"',
    listening: "सुन रहा हूँ... अब बोलिए",
    repeat: "दोबारा सुनें",
    slowVoice: "धीमी आवाज़",
    typeText: "लिखें",
    typePlaceholder: "हिन्दी या हिंग्लिश में लिखें...",
    send: "भेजें",
    confirmYes: "हाँ, पक्का करें",
    cancelNo: "नहीं, रद्द करें",
    requestCallback: "कॉल बैक मंगवाएं",
    policyActive: "साप्ताहिक सुरक्षा चालू",
    noPolicy: "कोई प्लान चालू नहीं",
    triggerLabel: "कारण",
    policyLabel: "प्लान",
    amountLabel: "भुगतान",
    timelineLabel: "क्लेम स्थिति",
    stages: { Reported: "दर्ज", Verified: "जाँच पूरी", Paid: "भुगतान हुआ" },
    welcomeReply:
      'माइक दबाएं या "हे कवच" बोलकर बारिश मुआवज़ा, ₹29 प्लान या पेमेंट स्थिति जानें।',
    didNotCatch: "माफ़ कीजिए, मैं समझ नहीं पाया। कृपया दोबारा बोलिए।",
    loudEnvironment:
      "वहाँ शोर ज़्यादा है। शांत जगह जाएं, नीचे बटन दबाएं या कॉल बैक मंगवाएं।",
    callbackConfirmed: (phone) =>
      `${phone} पर 2 मिनट में कॉल आएगा। तब तक निश्चिंत रहें।`,
    cancelledAction: "ठीक है, रद्द कर दिया। जरूरत होने पर फिर माइक दबाएं।",
    confirmPayoutPrompt: ({ zone, thresholdText, amount }) =>
      `हाँ, ${zone} में आज ${thresholdText} की सीमा पार हो गई है। क्या आपके UPI में ₹${amount} भेज दें, हाँ बोलें?`,
    payoutSentReply: (amount) =>
      `हो गया, ₹${amount} अभी आपके UPI में भेजे जा रहे हैं। किसी फॉर्म या फोटो की जरूरत नहीं है।`,
    notQualifiedReply: (reason) =>
      `${reason}। आप दूसरा इलाका जांच सकते हैं या अपने कवर के नियम देख सकते हैं।`,
    noActivePolicyReply: (weeklyPrice, dailyPayout) =>
      `आपका साप्ताहिक प्लान अभी चालू नहीं है। रोज़ ₹${dailyPayout} सुरक्षा के लिए ₹${weeklyPrice} प्रति सप्ताह वाला प्लान लें, हाँ बोलें?`,
    offerPlanReply: (weeklyPrice, dailyPayout) =>
      `कवच वीकली प्लान ₹${weeklyPrice} प्रति सप्ताह का है और तेज़ बारिश, गर्मी, प्रदूषण, हड़ताल या रास्ता बंद होने पर ₹${dailyPayout} रोज़ देता है। ₹${weeklyPrice} प्रति सप्ताह पक्का करने के लिए हाँ बोलें?`,
    planActivatedReply: (weeklyPrice, dailyPayout) =>
      `बढ़िया, आपका ₹${weeklyPrice} साप्ताहिक कवर चालू हो गया है। काम रुकने पर रोज़ ₹${dailyPayout} सीधे UPI में मिलेंगे।`,
    explainCoverageReply: (weeklyPrice, dailyPayout) =>
      `₹${weeklyPrice} हफ्ते में आपको बारिश 30 mm, गर्मी 43°C, AQI 400 या हड़ताल होने पर ₹${dailyPayout} रोज़ मिलते हैं। पैसा बिना किसी कागज़ के सीधे UPI में आता है।`,
    trackClaimReply: (stage, amount, zone) =>
      `${zone} के लिए आपका ₹${amount} का क्लेम अभी ${stage} चरण में है। पैसा सीधे आपके UPI में जाता है।`,
    noClaimYetReply:
      "आज अभी तक कोई क्लेम नहीं है। अपने इलाके की बारिश या गर्मी की पात्रता पूछें।",
    payoutStatusPaidReply: (amount, upiId) =>
      `${upiId} पर ₹${amount} भेजे जा चुके हैं। दोबारा सुनने के लिए रिपीट दबाएं।`,
    clarifyLocationReply: (label, opt1, opt2) =>
      `${label} से आपका मतलब ${opt1} है या ${opt2}? कृपया बोलें या नीचे चुनें।`,
    intentChips: {
      check_eligibility: "पात्रता जांचें",
      buy_plan: "₹29 प्लान लें",
      report_disruption: "बारिश/बंद बताएं",
      track_claim: "क्लेम ट्रैक करें",
      explain_coverage: "कवर समझें",
      payout_status: "पेमेंट स्थिति",
      confirm_yes: "हाँ, भेजें",
      confirm_no: "नहीं",
      unknown: "मदद",
    },
    disruptionNames: {
      rain: "तेज़ बारिश",
      heat: "तेज़ गर्मी",
      aqi: "खराब हवा (AQI)",
      strike: "हड़ताल / बंद",
      road_closure: "रास्ता बंद",
    },
    formatThreshold: (dtype, val, limit) => {
      if (dtype === "rain") return `बारिश (${val} mm/hr, सीमा ${limit})`;
      if (dtype === "heat") return `गर्मी (${val}°C, सीमा ${limit}°C)`;
      if (dtype === "aqi") return `AQI (${val}, सीमा ${limit})`;
      if (dtype === "strike") return "हड़ताल अलर्ट";
      return "रास्ता बंद अलर्ट";
    },
    formatNotQualified: (dtype, zoneName, val, limit) => {
      if (dtype === "rain")
        return `${zoneName} में बारिश ${val} mm/hr है, जो ${limit} mm/hr की सीमा से कम है।`;
      if (dtype === "heat")
        return `${zoneName} में तापमान ${val}°C है, जो ${limit}°C की सीमा से कम है।`;
      if (dtype === "aqi")
        return `${zoneName} में AQI ${val} है, जो ${limit} की सीमा से कम है।`;
      if (dtype === "strike")
        return `${zoneName} में अभी कोई हड़ताल या बंद दर्ज नहीं है।`;
      return `${zoneName} में अभी कोई बड़ा रास्ता बंद दर्ज नहीं है।`;
    },
  },
  ta: {
    tapToSpeak: 'மைக் தட்டவும் அல்லது "ஹே கவசம்" சொல்லவும்',
    listening: "கேட்கிறேன்... இப்போது பேசுங்கள்",
    repeat: "மீண்டும் கேள்",
    slowVoice: "மெதுவாக",
    typeText: "தட்டச்சு",
    typePlaceholder: "தமிழ் அல்லது Tanglish-ல் எழுதுங்கள்...",
    send: "அனுப்பு",
    confirmYes: "ஆமாம், உறுதி செய்",
    cancelNo: "இல்லை, ரத்து",
    requestCallback: "கால் பேக் கோரு",
    policyActive: "வாராந்திர பாதுகாப்பு செயல்",
    noPolicy: "திட்டம் செயலில் இல்லை",
    triggerLabel: "காரணம்",
    policyLabel: "திட்டம்",
    amountLabel: "தொகை",
    timelineLabel: "நிலவரம்",
    stages: { Reported: "பதிவு", Verified: "சரிபார்ப்பு", Paid: "அனுப்பப்பட்டது" },
    welcomeReply:
      'மழை நிவாரணம், ₹29 வாராந்திர திட்டம் அல்லது பண நிலவரம் அறிய மைக் தட்டி பேசுங்கள்.',
    didNotCatch: "மன்னிக்கவும், புரியவில்லை. தயவுசெய்து மீண்டும் சொல்லுங்கள்.",
    loudEnvironment:
      "சத்தம் அதிகமாக உள்ளது. அமைதியான இடத்திற்கு செல்லுங்கள் அல்லது கீழே உள்ள பட்டனைத் தட்டவும்.",
    callbackConfirmed: (phone) =>
      `${phone} எண்ணிற்கு 2 நிமிடத்தில் அழைப்பு வரும்.`,
    cancelledAction: "சரி, ரத்து செய்யப்பட்டது. தேவைப்படும்போது மீண்டும் பேசுங்கள்.",
    confirmPayoutPrompt: ({ zone, thresholdText, amount }) =>
      `ஆமாம், ${zone} பகுதியில் இன்று ${thresholdText} அளவை தாண்டியுள்ளது. உங்கள் UPI-க்கு ₹${amount} அனுப்பலாமா, ஆமாம் சொல்லுங்கள்?`,
    payoutSentReply: (amount) =>
      `முடிந்தது, ₹${amount} இப்போது உங்கள் UPI-க்கு அனுப்பப்படுகிறது. படிவம் எதுவும் தேவையில்லை.`,
    notQualifiedReply: (reason) =>
      `${reason}. வேறு பகுதியை சரிபார்க்கலாம் அல்லது விதிகளைப் பார்க்கலாம்.`,
    noActivePolicyReply: (weeklyPrice, dailyPayout) =>
      `உங்களிடம் தற்போது செயலில் உள்ள திட்டம் இல்லை. வாரம் ₹${weeklyPrice} செலுத்தி தினம் ₹${dailyPayout} பெற ஆமாம் சொல்லுங்கள்.`,
    offerPlanReply: (weeklyPrice, dailyPayout) =>
      `கவசம் வாராந்திர திட்டம் வாரம் ₹${weeklyPrice} மற்றும் கனமழை, வெயில், மாசு, வேலைநிறுத்தம் அல்லது சாலை அடைப்பிற்கு தினம் ₹${dailyPayout} தரும். ₹${weeklyPrice} திட்டத்தை தொடங்க ஆமாம் சொல்லுங்கள்?`,
    planActivatedReply: (weeklyPrice, dailyPayout) =>
      `சரி, உங்கள் ₹${weeklyPrice} வாராந்திர பாதுகாப்பு இப்போது தொடங்கியது. வேலை தடைபடும் நாட்களில் ₹${dailyPayout} நேரடியாக UPI-க்கு வரும்.`,
    explainCoverageReply: (weeklyPrice, dailyPayout) =>
      `வாரம் ₹${weeklyPrice}-க்கு மழை 30 mm, வெயில் 43°C, AQI 400 அல்லது வேலைநிறுத்தத்தில் தினம் ₹${dailyPayout} கிடைக்கும். எந்த படிவமும் இல்லாமல் UPI-க்கு பணம் வரும்.`,
    trackClaimReply: (stage, amount, zone) =>
      `${zone} பகுதிக்கான ₹${amount} கோரிக்கை தற்போது ${stage} நிலையில் உள்ளது.`,
    noClaimYetReply:
      "இன்று இதுவரை கோரிக்கை இல்லை. உங்கள் பகுதியில் மழை அல்லது வெயில் தகுதியை கேளுங்கள்.",
    payoutStatusPaidReply: (amount, upiId) =>
      `${upiId}-க்கு ₹${amount} அனுப்பப்பட்டுவிட்டது. மீண்டும் கேட்க ரிப்பீட் தட்டவும்.`,
    clarifyLocationReply: (label, opt1, opt2) =>
      `${label} என்பதில் ${opt1} அல்லது ${opt2} எதைச் சொல்கிறீர்கள்? கீழே தேர்வு செய்யவும்.`,
    intentChips: {
      check_eligibility: "தகுதி சரிபார்",
      buy_plan: "₹29 திட்டம் வாங்கு",
      report_disruption: "மழை/தடை பதிவு",
      track_claim: "கோரிக்கை நிலை",
      explain_coverage: "பாதுகாப்பு விவரம்",
      payout_status: "பணம் நிலை",
      confirm_yes: "ஆமாம்",
      confirm_no: "இல்லை",
      unknown: "உதவி",
    },
    disruptionNames: {
      rain: "கனமழை",
      heat: "அதிக வெயில்",
      aqi: "மாசு (AQI)",
      strike: "வேலைநிறுத்தம்",
      road_closure: "சாலை அடைப்பு",
    },
    formatThreshold: (dtype, val, limit) => {
      if (dtype === "rain") return `மழை (${val} mm/hr, வரம்பு ${limit})`;
      if (dtype === "heat") return `வெயில் (${val}°C, வரம்பு ${limit}°C)`;
      if (dtype === "aqi") return `AQI (${val}, வரம்பு ${limit})`;
      if (dtype === "strike") return "வேலைநிறுத்த எச்சரிக்கை";
      return "சாலை அடைப்பு எச்சரிக்கை";
    },
    formatNotQualified: (dtype, zoneName, val, limit) => {
      if (dtype === "rain")
        return `${zoneName} பகுதியில் மழை ${val} mm/hr மட்டுமே, ${limit} mm/hr வரம்பை விட குறைவு.`;
      if (dtype === "heat")
        return `${zoneName} பகுதியில் வெப்பம் ${val}°C மட்டுமே, ${limit}°C வரம்பை விட குறைவு.`;
      if (dtype === "aqi")
        return `${zoneName} பகுதியில் AQI ${val} மட்டுமே, ${limit} வரம்பை விட குறைவு.`;
      if (dtype === "strike")
        return `${zoneName} பகுதியில் தற்போது வேலைநிறுத்தம் எதுவும் இல்லை.`;
      return `${zoneName} பகுதியில் தற்போது பெரிய சாலை அடைப்பு எதுவும் இல்லை.`;
    },
  },
  kn: {
    tapToSpeak: 'ಮೈಕ್ ಒತ್ತಿ ಅಥವಾ "ಹೇ ಕವಚ್" ಹೇಳಿ',
    listening: "ಕೇಳುತ್ತಿದ್ದೇನೆ... ಈಗ ಮಾತನಾಡಿ",
    repeat: "ಮತ್ತೆ ಕೇಳಿ",
    slowVoice: "ನಿಧಾನ ಧ್ವನಿ",
    typeText: "ಟೈಪ್ ಮಾಡಿ",
    typePlaceholder: "ಕನ್ನಡ ಅಥವಾ Kanglish ನಲ್ಲಿ ಬರೆಯಿರಿ...",
    send: "ಕಳುಹಿಸಿ",
    confirmYes: "ಹೌದು, ಖಚಿತಪಡಿಸಿ",
    cancelNo: "ಬೇಡ, ರದ್ದುಮಾಡಿ",
    requestCallback: "ಕಾಲ್ ಬ್ಯಾಕ್ ಕೇಳಿ",
    policyActive: "ವಾರದ ರಕ್ಷಣೆ ಸಕ್ರಿಯ",
    noPolicy: "ಯೋಜನೆ ಸಕ್ರಿಯವಾಗಿಲ್ಲ",
    triggerLabel: "ಕಾರಣ",
    policyLabel: "ಯೋಜನೆ",
    amountLabel: "ಮೊತ್ತ",
    timelineLabel: "ಕ್ಲೈಮ್ ಹಂತ",
    stages: { Reported: "ದಾಖಲಾಗಿದೆ", Verified: "ಪರಿಶೀಲನೆ", Paid: "ಪಾವತಿಸಲಾಗಿದೆ" },
    welcomeReply:
      'ಮಳೆ ಪರಿಹಾರ, ₹29 ವಾರದ ಯೋಜನೆ ಅಥವಾ ಪಾವತಿ ಸ್ಥಿತಿ ತಿಳಿಯಲು ಮೈಕ್ ಒತ್ತಿ ಮಾತನಾಡಿ.',
    didNotCatch: "ಕ್ಷಮಿಸಿ, ಸರಿಯಾಗಿ ಕೇಳಿಸಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.",
    loudEnvironment:
      "ಅಲ್ಲಿ ಶಬ್ದ ಜಾಸ್ತಿ ಇದೆ. ಶಾಂತ ಜಾಗಕ್ಕೆ ಹೋಗಿ, ಕೆಳಗಿನ ಬಟನ್ ಒತ್ತಿ ಅಥವಾ ಕಾಲ್ ಬ್ಯಾಕ್ ಕೇಳಿ.",
    callbackConfirmed: (phone) =>
      `${phone} ಸಂಖ್ಯೆಗೆ 2 ನಿಮಿಷದಲ್ಲಿ ಕರೆ ಬರುತ್ತದೆ.`,
    cancelledAction: "ಸರಿ, ರದ್ದು ಮಾಡಲಾಗಿದೆ. ಅಗತ್ಯವಿದ್ದಾಗ ಮೈಕ್ ಒತ್ತಿ.",
    confirmPayoutPrompt: ({ zone, thresholdText, amount }) =>
      `ಹೌದು, ${zone} ನಲ್ಲಿ ಇಂದು ${thresholdText} ಮಿತಿ ದಾಟಿದೆ. ನಿಮ್ಮ UPI ಗೆ ₹${amount} ಕಳುಹಿಸಲೇ, ಹೌದು ಹೇಳಿ?`,
    payoutSentReply: (amount) =>
      `ಆಯಿತು, ₹${amount} ಈಗ ನಿಮ್ಮ UPI ಗೆ ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ. ಯಾವುದೇ ಫಾರ್ಮ್ ಅಥವಾ ಫೋಟೋ ಬೇಕಿಲ್ಲ.`,
    notQualifiedReply: (reason) =>
      `${reason}. ನೀವು ಬೇರೆ ಪ್ರದೇಶವನ್ನು ಪರಿಶೀಲಿಸಬಹುದು ಅಥವಾ ನಿಯಮಗಳನ್ನು ನೋಡಬಹುದು.`,
    noActivePolicyReply: (weeklyPrice, dailyPayout) =>
      `ನಿಮ್ಮಲ್ಲಿ ಸದ್ಯಕ್ಕೆ ಸಕ್ರಿಯ ಯೋಜನೆ ಇಲ್ಲ. ದಿನಕ್ಕೆ ₹${dailyPayout} ರಕ್ಷಣೆಗೆ ವಾರಕ್ಕೆ ₹${weeklyPrice} ಯೋಜನೆ ಪಡೆಯಲು ಹೌದು ಹೇಳಿ.`,
    offerPlanReply: (weeklyPrice, dailyPayout) =>
      `ಕವಚ್ ವಾರದ ಯೋಜನೆ ವಾರಕ್ಕೆ ₹${weeklyPrice} ಆಗಿದ್ದು ಮಳೆ, ಬಿಸಿಲು, ಮಾಲಿನ್ಯ, ಬಂದ್ ಅಥವಾ ರಸ್ತೆ ಬಂದ್ ಆದರೆ ದಿನಕ್ಕೆ ₹${dailyPayout} ನೀಡುತ್ತದೆ. ₹${weeklyPrice} ಖಚಿತಪಡಿಸಲು ಹೌದು ಹೇಳಿ?`,
    planActivatedReply: (weeklyPrice, dailyPayout) =>
      `ಶುಭ, ನಿಮ್ಮ ₹${weeklyPrice} ವಾರದ ರಕ್ಷಣೆ ಈಗ ಸಕ್ರಿಯವಾಗಿದೆ. ಕೆಲಸ ನಿಂತ ದಿನಗಳಲ್ಲಿ ₹${dailyPayout} ನೇರವಾಗಿ UPI ಗೆ ಬರುತ್ತದೆ.`,
    explainCoverageReply: (weeklyPrice, dailyPayout) =>
      `ವಾರಕ್ಕೆ ₹${weeklyPrice} ಗೆ ಮಳೆ 30 mm, ಬಿಸಿಲು 43°C, AQI 400 ಅಥವಾ ಬಂದ್ ಆದರೆ ದಿನಕ್ಕೆ ₹${dailyPayout} ಸಿಗುತ್ತದೆ. ಯಾವುದೇ ಕಾಗದಪತ್ರ ಇಲ್ಲದೆ UPI ಗೆ ಹಣ ಬರುತ್ತದೆ.`,
    trackClaimReply: (stage, amount, zone) =>
      `${zone} ಪ್ರದೇಶದ ನಿಮ್ಮ ₹${amount} ಕ್ಲೈಮ್ ಈಗ ${stage} ಹಂತದಲ್ಲಿದೆ.`,
    noClaimYetReply:
      "ಇಂದು ಇನ್ನೂ ಯಾವುದೇ ಕ್ಲೈಮ್ ಇಲ್ಲ. ನಿಮ್ಮ ಪ್ರದೇಶದಲ್ಲಿ ಮಳೆ ಅಥವಾ ಬಿಸಿಲಿನ ಅರ್ಹತೆ ಕೇಳಿ.",
    payoutStatusPaidReply: (amount, upiId) =>
      `${upiId} ಗೆ ₹${amount} ಪಾವತಿಸಲಾಗಿದೆ. ಮತ್ತೆ ಕೇಳಲು ರಿಪೀಟ್ ಒತ್ತಿ.`,
    clarifyLocationReply: (label, opt1, opt2) =>
      `${label} ಎಂದರೆ ${opt1} ಅಥವಾ ${opt2}? ದಯವಿಟ್ಟು ಹೇಳಿ ಅಥವಾ ಕೆಳಗೆ ಆರಿಸಿ.`,
    intentChips: {
      check_eligibility: "ಅರ್ಹತೆ ಪರಿಶೀಲಿಸಿ",
      buy_plan: "₹29 ಯೋಜನೆ ಪಡೆಯಿರಿ",
      report_disruption: "ಮಳೆ/ರಸ್ತೆ ಬಂದ್ ತಿಳಿಸಿ",
      track_claim: "ಕ್ಲೈಮ್ ಸ್ಥಿತಿ",
      explain_coverage: "ರಕ್ಷಣೆ ವಿವರ",
      payout_status: "ಹಣದ ಸ್ಥಿತಿ",
      confirm_yes: "ಹೌದು",
      confirm_no: "ಬೇಡ",
      unknown: "ಸಹಾಯ",
    },
    disruptionNames: {
      rain: "ಭಾರಿ ಮಳೆ",
      heat: "ಅತಿಯಾದ ಬಿಸಿಲು",
      aqi: "ಹೆಚ್ಚು ಮಾಲಿನ್ಯ",
      strike: "ಬಂದ್ / ಮುಷ್ಕರ",
      road_closure: "ರಸ್ತೆ ಬಂದ್",
    },
    formatThreshold: (dtype, val, limit) => {
      if (dtype === "rain") return `ಮಳೆ (${val} mm/hr, ಮಿತಿ ${limit})`;
      if (dtype === "heat") return `ಬಿಸಿಲು (${val}°C, ಮಿತಿ ${limit}°C)`;
      if (dtype === "aqi") return `AQI (${val}, ಮಿತಿ ${limit})`;
      if (dtype === "strike") return "ಬಂದ್ ಎಚ್ಚರಿಕೆ";
      return "ರಸ್ತೆ ಬಂದ್ ಎಚ್ಚರಿಕೆ";
    },
    formatNotQualified: (dtype, zoneName, val, limit) => {
      if (dtype === "rain")
        return `${zoneName} ನಲ್ಲಿ ಮಳೆ ${val} mm/hr ಇದೆ, ಇದು ${limit} mm/hr ಮಿತಿಗಿಂತ ಕಡಿಮೆ.`;
      if (dtype === "heat")
        return `${zoneName} ನಲ್ಲಿ ಬಿಸಿಲು ${val}°C ಇದೆ, ಇದು ${limit}°C ಮಿತಿಗಿಂತ ಕಡಿಮೆ.`;
      if (dtype === "aqi")
        return `${zoneName} ನಲ್ಲಿ AQI ${val} ಇದೆ, ಇದು ${limit} ಮಿತಿಗಿಂತ ಕಡಿಮೆ.`;
      if (dtype === "strike")
        return `${zoneName} ನಲ್ಲಿ ಸದ್ಯಕ್ಕೆ ಯಾವುದೇ ಬಂದ್ ದಾಖಲಾಗಿಲ್ಲ.`;
      return `${zoneName} ನಲ್ಲಿ ಸದ್ಯಕ್ಕೆ ಯಾವುದೇ ದೊಡ್ಡ ರಸ್ತೆ ಬಂದ್ ಇಲ್ಲ.`;
    },
  },
  mr: {
    tapToSpeak: 'माईक दाबा किंवा म्हणा "हे कवच"',
    listening: "ऐकत आहे... आता बोला",
    repeat: "पुन्हा ऐका",
    slowVoice: "हळू आवाज",
    typeText: "टाइप करा",
    typePlaceholder: "मराठी किंवा Minglish मध्ये लिहा...",
    send: "पाठवा",
    confirmYes: "हो, नक्की करा",
    cancelNo: "नाही, रद्द करा",
    requestCallback: "कॉल बॅक मागवा",
    policyActive: "साप्ताहिक संरक्षण सुरू",
    noPolicy: "प्लॅन सुरू नाही",
    triggerLabel: "कारण",
    policyLabel: "प्लॅन",
    amountLabel: "रक्कम",
    timelineLabel: "क्लेम टप्पा",
    stages: { Reported: "नोंदवले", Verified: "तपासले", Paid: "पाठवले" },
    welcomeReply:
      'पाऊस मदत, ₹29 आठवड्याचा प्लॅन किंवा पेमेंट स्थितीसाठी माईक दाबून बोला.',
    didNotCatch: "माफ करा, नीट ऐकू आले नाही. कृपया पुन्हा बोला.",
    loudEnvironment:
      "तिथे आवाज खूप आहे. शांत जागी जा, खालील बटण दाबा किंवा कॉल बॅक मागवा.",
    callbackConfirmed: (phone) =>
      `${phone} वर 2 मिनिटांत कॉल येईल.`,
    cancelledAction: "ठीक आहे, रद्द केले. गरज असल्यास पुन्हा माईक दाबा.",
    confirmPayoutPrompt: ({ zone, thresholdText, amount }) =>
      `हो, ${zone} मध्ये आज ${thresholdText} मर्यादा ओलांडली आहे. तुमच्या UPI वर ₹${amount} पाठवू का, हो म्हणा?`,
    payoutSentReply: (amount) =>
      `झाले, ₹${amount} आता तुमच्या UPI वर पाठवले जात आहेत. कोणताही फॉर्म किंवा फोटो लागत नाही.`,
    notQualifiedReply: (reason) =>
      `${reason}. तुम्ही दुसरा भाग तपासू शकता किंवा नियम पाहू शकता.`,
    noActivePolicyReply: (weeklyPrice, dailyPayout) =>
      `तुमचा साप्ताहिक प्लॅन सध्या सुरू नाही. रोज ₹${dailyPayout} संरक्षणासाठी ₹${weeklyPrice} प्रति आठवडा प्लॅन सुरू करू का?`,
    offerPlanReply: (weeklyPrice, dailyPayout) =>
      `कवच वीकली प्लॅन ₹${weeklyPrice} प्रति आठवडा आहे आणि पाऊस, ऊन, प्रदूषण, संप किंवा रस्ता बंद असल्यास रोज ₹${dailyPayout} देतो. ₹${weeklyPrice} नक्की करण्यासाठी हो म्हणा?`,
    planActivatedReply: (weeklyPrice, dailyPayout) =>
      `छान, तुमचे ₹${weeklyPrice} साप्ताहिक संरक्षण सुरू झाले आहे. काम थांबल्यास रोज ₹${dailyPayout} थेट UPI वर येतील.`,
    explainCoverageReply: (weeklyPrice, dailyPayout) =>
      `₹${weeklyPrice} आठवड्याला पाऊस 30 mm, ऊन 43°C, AQI 400 किंवा संप झाल्यास रोज ₹${dailyPayout} मिळतात. कागदपत्रांशिवाय पैसे थेट UPI वर येतात.`,
    trackClaimReply: (stage, amount, zone) =>
      `${zone} साठी तुमचा ₹${amount} क्लेम सध्या ${stage} टप्प्यावर आहे.`,
    noClaimYetReply:
      "आज अजून कोणताही क्लेम नाही. तुमच्या भागातील पाऊस किंवा उन्हाची पात्रता विचारा.",
    payoutStatusPaidReply: (amount, upiId) =>
      `${upiId} वर ₹${amount} पाठवले आहेत. पुन्हा ऐकण्यासाठी रिपीट दाबा.`,
    clarifyLocationReply: (label, opt1, opt2) =>
      `${label} म्हणजे ${opt1} की ${opt2}? कृपया बोला किंवा खाली निवडा.`,
    intentChips: {
      check_eligibility: "पात्रता तपासा",
      buy_plan: "₹29 प्लॅन घ्या",
      report_disruption: "पाऊस/बंद कळवा",
      track_claim: "क्लेम तपासा",
      explain_coverage: "कव्हर माहिती",
      payout_status: "पेमेंट स्थिती",
      confirm_yes: "हो, पाठवा",
      confirm_no: "नाही",
      unknown: "मदत",
    },
    disruptionNames: {
      rain: "मुसळधार पाऊस",
      heat: "तीव्र ऊन",
      aqi: "धूर / प्रदूषण",
      strike: "संप / बंद",
      road_closure: "रस्ता बंद",
    },
    formatThreshold: (dtype, val, limit) => {
      if (dtype === "rain") return `पाऊस (${val} mm/hr, मर्यादा ${limit})`;
      if (dtype === "heat") return `ऊन (${val}°C, मर्यादा ${limit}°C)`;
      if (dtype === "aqi") return `AQI (${val}, मर्यादा ${limit})`;
      if (dtype === "strike") return "संप सूचना";
      return "रस्ता बंद सूचना";
    },
    formatNotQualified: (dtype, zoneName, val, limit) => {
      if (dtype === "rain")
        return `${zoneName} मध्ये पाऊस ${val} mm/hr आहे, जो ${limit} mm/hr मर्यादेपेक्षा कमी आहे.`;
      if (dtype === "heat")
        return `${zoneName} मध्ये तापमान ${val}°C आहे, जे ${limit}°C मर्यादेपेक्षा कमी आहे.`;
      if (dtype === "aqi")
        return `${zoneName} मध्ये AQI ${val} आहे, जो ${limit} मर्यादेपेक्षा कमी आहे.`;
      if (dtype === "strike")
        return `${zoneName} मध्ये सध्या कोणताही संप नोंदवला गेलेला नाही.`;
      return `${zoneName} मध्ये सध्या कोणताही मोठा रस्ता बंद नाही.`;
    },
  },
};

export function getUiStrings(lang: LanguageCode): UiStrings {
  return UI_COPY[lang] ?? UI_COPY.en;
}
