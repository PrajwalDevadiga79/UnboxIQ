import type { AuditResult, BuyerAssistantResponse } from '@/types';
import { seedAudits } from '@/store/seed-data';

export function getDemoAuditResult(orderId: string, lang: string): AuditResult | null {
  const audit = seedAudits.find((a) => a.orderId === orderId);
  if (!audit) return null;

  const explanations: Record<string, Record<string, string>> = {
    'ORD-402': {
      hi: 'वापस किया गया आइटम पूरी तरह से अलग प्रोडक्ट है। नेवी एम्ब्रॉइडर्ड कुर्ता भेजा गया था लेकिन प्लेन ग्रे टी-शर्ट वापस आई — यह स्पष्ट गलत-आइटम स्वैप है। तुरंत SAFE-T क्लेम दाखिल करें।',
      kn: 'ಹಿಂತಿರುಗಿಸಿದ ವಸ್ತು ಸಂಪೂರ್ಣವಾಗಿ ಬೇರೆ ಉತ್ಪನ್ನವಾಗಿದೆ. ನೇವಿ ಎಂಬ್ರಾಯ್ಡರ್ಡ್ ಕುರ್ತಾ ಕಳುಹಿಸಲಾಗಿತ್ತು ಆದರೆ ಪ್ಲೇನ್ ಗ್ರೇ ಟಿ-ಶರ್ಟ್ ಹಿಂತಿರುಗಿದೆ — ಇದು ಸ್ಪಷ್ಟ ತಪ್ಪು-ವಸ್ತು ಸ್ವಾಪ್. ತಕ್ಷಣ SAFE-T ಕ್ಲೇಮ್ ಸಲ್ಲಿಸಿ.',
    },
    'ORD-405': {
      hi: 'वही लेहेंगा सेट वापस किया गया, लेकिन ब्रांड टैग जानबूझकर काट दिया गया है और कॉलर के पास एक दाग दिखाई दे रहा है। इससे पता चलता है कि आइटम पहना गया था और मूल स्थिति में नहीं है।',
      kn: 'ಅದೇ ಲೆಹೆಂಗಾ ಸೆಟ್ ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ, ಆದರೆ ಬ್ರ್ಯಾಂಡ್ ಟ್ಯಾಗ್ ಉದ್ದೇಶಪೂರ್ವಕವಾಗಿ ಕತ್ತರಿಸಲಾಗಿದೆ ಮತ್ತು ಕಾಲರ್ ಬಳಿ ಕಲೆ ಕಾಣಿಸುತ್ತಿದೆ. ಇದು ವಸ್ತುವನ್ನು ಧರಿಸಲಾಗಿದೆ ಎಂದು ಸೂಚಿಸುತ್ತದೆ.',
    },
    'ORD-408': {
      hi: 'एक खाली बॉक्स वापस किया गया। ANC वायरलेस ईयरबड्स और सभी एक्सेसरीज पूरी तरह गायब हैं। 148g वज़न अंतर (61.7%) पुष्टि करता है कि सिर्फ पैकेजिंग वापस की गई। यह गंभीर खाली-बॉक्स फ्रॉड केस है।',
      kn: 'ಖಾಲಿ ಬಾಕ್ಸ್ ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ. ANC ವೈರ್‌ಲೆಸ್ ಇಯರ್‌ಬಡ್ಸ್ ಮತ್ತು ಎಲ್ಲಾ ಪರಿಕರಗಳು ಸಂಪೂರ್ಣವಾಗಿ ಕಾಣೆಯಾಗಿವೆ. 148g ತೂಕ ವ್ಯತ್ಯಾಸ (61.7%) ಪ್ಯಾಕೇಜಿಂಗ್ ಮಾತ್ರ ಹಿಂತಿರುಗಿಸಲಾಗಿದೆ ಎಂದು ಖಚಿತಪಡಿಸುತ್ತದೆ.',
    },
    'ORD-411': {
      hi: 'यह एक वास्तविक रिटर्न है। रनिंग शूज UK-9 मूल स्थिति में हैं — टैग बरकरार, कोई घिसावट नहीं, वज़न मेल खाता है। तेज़ रीस्टॉक के लिए ऑटो-क्लियर किया गया।',
      kn: 'ಇದು ನಿಜವಾದ ರಿಟರ್ನ್. ರನ್ನಿಂಗ್ ಶೂಸ್ UK-9 ಮೂಲ ಸ್ಥಿತಿಯಲ್ಲಿವೆ — ಟ್ಯಾಗ್ ಸುರಕ್ಷಿತ, ಸವೆತವಿಲ್ಲ, ತೂಕ ಹೊಂದಿಕೆಯಾಗುತ್ತದೆ. ತ್ವರಿತ ರೀಸ್ಟಾಕ್‌ಗೆ ಆಟೋ-ಕ್ಲಿಯರ್.',
    },
  };

  let result = { ...audit, timestamp: new Date().toISOString() };

  if (lang !== 'en' && explanations[orderId]?.[lang]) {
    result = { ...result, sellerExplanation: explanations[orderId][lang] };
  }

  return result;
}

export function getDemoBuyerResponse(orderId: string, question: string, lang: string): BuyerAssistantResponse {
  const lower = question.toLowerCase();

  if (
    lower.includes('how many') ||
    lower.includes('fake') ||
    lower.includes('genuine') ||
    lower.includes('returned') ||
    lower.includes('kitne') ||
    lower.includes('eshtu')
  ) {
    const flagged = seedAudits.filter((a) => a.verdict !== 'Verified Match');
    const genuine = seedAudits.filter((a) => a.verdict === 'Verified Match');
    return {
      answer:
        lang === 'hi'
          ? `कुल 4 ऑर्डर लौटाए गए हैं: इनमें से ${flagged.length} रिटर्न फेक/फ्लैग किए गए हैं (ORD-402 स्वैप, ORD-405 कटा टैग/दाग, ORD-408 खाली बॉक्स) और ${genuine.length} रिटर्न वास्तविक (Verified Match: ORD-411) है।`
          : lang === 'kn'
          ? `ಒಟ್ಟು 4 ಆರ್ಡರ್‌ಗಳು ಹಿಂತಿರುಗಿವೆ: ಅದರಲ್ಲಿ ${flagged.length} ನಕಲಿ/ಫ್ಲ್ಯಾಗ್ ಮಾಡಿದ ರಿಟರ್ನ್‌ಗಳು (ORD-402 ಸ್ವಾಪ್, ORD-405 ಟ್ಯಾಗ್ ಕತ್ತರಿಸಲಾಗಿದೆ, ORD-408 ಖಾಲಿ ಬಾಕ್ಸ್) ಮತ್ತು ${genuine.length} ನಿಜವಾದ ರಿಟರ್ನ್ (ORD-411) ಇದೆ.`
          : `Out of 4 returned orders, ${flagged.length} are fake/flagged returns (ORD-402: Suspected Swap, ORD-405: Missing Tag / Visible Wear, ORD-408: Empty Box) and ${genuine.length} is a genuine return (ORD-411: Verified Match).`,
      tips: [
        'Review flagged disputes in /review',
        'Generate SAFE-T / SPF PDFs in /claims',
        'ORD-411 is auto-cleared for restock',
      ],
    };
  }

  const responses: Record<string, BuyerAssistantResponse> = {
    'ORD-402': {
      answer: lang === 'hi'
        ? 'हाँ, आप इस कुर्ते को 15 दिनों के भीतर वापस कर सकते हैं। कृपया सुनिश्चित करें कि ब्रांड टैग लगा हो और आइटम अनवॉर्न हो। बिना टैग के रिफंड स्वीकार नहीं होगा।'
        : lang === 'kn'
        ? 'ಹೌದು, ನೀವು ಈ ಕುರ್ತಾವನ್ನು 15 ದಿನಗಳೊಳಗೆ ಹಿಂತಿರುಗಿಸಬಹುದು. ದಯವಿಟ್ಟು ಬ್ರ್ಯಾಂಡ್ ಟ್ಯಾಗ್ ಲಗತ್ತಿಸಲಾಗಿದೆ ಮತ್ತು ವಸ್ತು ಧರಿಸಿಲ್ಲ ಎಂದು ಖಚಿತಪಡಿಸಿಕೊಳ್ಳಿ.'
        : 'Yes, you can return this kurta within 15 days. Please ensure the brand tag is attached and the item is unworn. Returns without tags will not be eligible for a full refund.',
      tips: [
        lang === 'hi' ? 'ब्रांड टैग बरकरार रखें' : lang === 'kn' ? 'ಬ್ರ್ಯಾಂಡ್ ಟ್ಯಾಗ್ ಸುರಕ್ಷಿತವಾಗಿರಿಸಿ' : 'Keep the brand tag intact',
        lang === 'hi' ? 'वापसी से पहले तस्वीरें लें' : lang === 'kn' ? 'ಹಿಂತಿರುಗಿಸುವ ಮೊದಲು ಫೋಟೋ ತೆಗೆಯಿರಿ' : 'Take photos before returning',
        lang === 'hi' ? 'मूल पैकेजिंग का उपयोग करें' : lang === 'kn' ? 'ಮೂಲ ಪ್ಯಾಕೇಜಿಂಗ್ ಬಳಸಿ' : 'Use original packaging',
      ],
    },
    default: {
      answer: lang === 'hi'
        ? 'कृपया अपनी वापसी के बारे में अधिक विवरण दें। हमारी नीति के अनुसार, आइटम मूल स्थिति में, टैग और सील बरकरार होने चाहिए।'
        : lang === 'kn'
        ? 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ರಿಟರ್ನ್ ಬಗ್ಗೆ ಹೆಚ್ಚಿನ ವಿವರಗಳನ್ನು ನೀಡಿ. ನಮ್ಮ ನೀತಿಯ ಪ್ರಕಾರ, ವಸ್ತುಗಳು ಮೂಲ ಸ್ಥಿತಿಯಲ್ಲಿರಬೇಕು.'
        : 'Please provide more details about your return. Per our policy, items must be in original condition with tags and seals intact.',
      tips: [
        lang === 'hi' ? 'टैग और सील बरकरार रखें' : lang === 'kn' ? 'ಟ್ಯಾಗ್ ಮತ್ತು ಸೀಲ್ ಸುರಕ್ಷಿತವಾಗಿರಿಸಿ' : 'Keep tags and seals intact',
        lang === 'hi' ? 'रिटर्न विंडो चेक करें' : lang === 'kn' ? 'ರಿಟರ್ನ್ ವಿಂಡೋ ಪರಿಶೀಲಿಸಿ' : 'Check the return window',
      ],
    },
  };

  return responses[orderId] || responses.default;
}
