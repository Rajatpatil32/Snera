'use strict';

// Examples are plain text so hosts can copy them with their line breaks intact.
const guides = {
  'whatsapp-invitation-message': {
    lang: 'en-IN',
    title: 'WhatsApp Invitation Messages to Send With a Video',
    label: 'WhatsApp invitation messages',
    heading: 'What to write when you send an invitation video on WhatsApp',
    intro: 'Give guests the occasion, date, time and venue in the chat so they can find the details later. Copy a message below and replace the words in brackets.',
    sections: [
      {
        title: 'A short invitation for a family group',
        body: 'Open with the occasion and the name guests know. Put the date and time on their own line. If relatives are travelling, include the city even when everyone knows the venue.',
        example: 'We’re celebrating [name]’s engagement and would love to see you there!\n[Day, date and year] at [time]\n[Venue, area, city]\nPlease tell us by [date] how many of you can join us.'
      },
      {
        title: 'A housewarming invitation with directions',
        body: 'A map pin can land on the wrong side of a housing society. Check it on your phone and add the entrance guests should use. Send the flat number privately if the group includes people you don’t know.',
        example: 'Please join us for our griha pravesh on [date] at [time], followed by lunch at [time].\n[Society, locality, city] • Enter through [gate or landmark].\nMap link [paste map link]\nWith love, [hosts]'
      },
      {
        title: 'A personal note to a friend',
        body: 'For an individual chat, one shared memory can make a group invitation feel personal. When you need a reply, ask a specific question that your friend can answer in a few words.',
        example: 'Hi [name], remember [shared memory]? We’d love to make another one with you at our anniversary dinner.\n[Date] at [time], [restaurant and city].\nCan I save you a seat?'
      },
      {
        title: 'A reminder when the plan changes',
        body: 'If a time or venue changes after you have shared the video, send the correction as a fresh message. Put the change first and repeat the full details so no one has to scroll back.',
        example: 'New venue for [occasion] on [date]\nPlease come to [new venue, area, city] instead of the venue shown in the video. We still start at [time].\nHere’s the updated pin [map link]. Please reply when you see this.'
      },
      {
        title: 'Send the video and check the message together',
        body: 'In SNERA, play the free preview and check the names and schedule. Once your payment is verified and the video is ready, download the MP4 from My video orders. Attach it in WhatsApp and add your message as a caption or send it separately. Open the map link once before sending.'
      }
    ],
    templates: ['ring-affair', 'house', 'anniversary']
  },
  'wedding-invitation-wording': {
    lang: 'en-IN',
    title: 'Indian Wedding Invitation Wording in English for WhatsApp',
    label: 'Wedding invitation wording',
    heading: 'Indian wedding invitation wording for families and couples',
    intro: 'Adapt these English wedding invitation examples for a family announcement, a personal WhatsApp message, a sangeet schedule or a reception.',
    sections: [
      {
        title: 'A formal invitation from both families',
        body: 'Use the family names in Hosted by and the couple’s names on the cover. Put the blessing in Personal message. If the ceremony has a fixed muhurat, give the arrival time separately so guests know when to be seated.',
        example: 'The [surname] and [surname] families invite you to the wedding of [name] and [name].\nPlease join us on [date] at [venue, city]. Kindly arrive by [time] for the wedding ceremony at [time].\nYour blessings would mean a great deal to us.'
      },
      {
        title: 'A short message from the couple',
        body: 'If your names and wedding date already appear in the video, use the message scene for a personal line. SNERA’s Personal message field accepts up to 180 characters. Read it aloud once to check that it feels like something you would say.',
        example: 'You’ve been part of our story in so many ways. We’d love to have you beside us as we get married.'
      },
      {
        title: 'A save the date before the formal invitation',
        body: 'Give travelling guests the city and the confirmed date. If you are still deciding on the venue, leave the address out and say when you will send the details.',
        example: 'Please save [date] for our wedding in [city]. We would love to celebrate with you! We’ll send the venue and timings in [month].\nWith love, [names]'
      },
      {
        title: 'Haldi, mehndi and sangeet on different days',
        body: 'Enter the wedding date, time and venue in Details. Use Event schedule for up to four extra functions. Replace the sample entries and remove any functions these guests won’t attend. Give every function a date and location, even when two are at the same hotel.',
        example: 'Haldi • [date], 10 am • Pool lawn, [hotel]\nMehndi • [date], 4 pm • Garden terrace, [hotel]\nSangeet • [date], 7 pm • Grand ballroom, [hotel]'
      },
      {
        title: 'A reception invitation after a private wedding',
        body: 'Name the reception in the first line so guests know which event to attend. Use the reception date as the main date on the video. If dinner starts later, include both times in the accompanying message.',
        example: 'We’re married! Please join us for a reception to celebrate with family and friends.\n[Date] at [venue, city]\nWelcome drinks from [time] and dinner from [time].\nWith love, [names]'
      },
      {
        title: 'An RSVP for guests coming from out of town',
        body: 'Choose one person to collect replies. Keep their name in the RSVP field and send travel questions in a private chat. Count guests for each function separately when you are arranging meals or transport.',
        example: 'Please reply to [contact name] by [date] with the number attending each function. If you need a station pickup, please send your train number and arrival time privately.'
      }
    ],
    templates: ['royal-vows', 'rajput-saga', 'reception-luxe']
  },
  'hindi-invitation-maker': {
    lang: 'hi-IN',
    title: 'हिंदी में शादी और जन्मदिन का वीडियो निमंत्रण कैसे बनाएँ',
    label: 'हिंदी में निमंत्रण बनाएँ',
    heading: 'हिंदी में वीडियो निमंत्रण कैसे बनाएँ',
    intro: 'शादी, जन्मदिन या गृह प्रवेश के लिए अपने शब्दों में न्योता लिखें। यहाँ जानें कि SNERA पर हिंदी कैसे चुनें, क्या लिखें और वीडियो WhatsApp पर कैसे भेजें।',
    sections: [
      {
        title: 'डिज़ाइन चुनें और हिंदी में लिखना शुरू करें',
        body: 'अपनी पसंद का डिज़ाइन खोलें और नमूना देखें। Customize this invitation चुनें। अब Style में जाकर Invitation language में Hindi चुनें। इससे वीडियो में कुछ शीर्षक हिंदी में दिखेंगे। नाम, पता और आपका संदेश अपने आप अनुवाद नहीं होते। इन्हें Details में हिंदी कीबोर्ड से लिखें या कहीं और से कॉपी करके डालें।'
      },
      {
        title: 'शादी के निमंत्रण में किस जगह क्या लिखें',
        body: 'Name(s) में दोनों के नाम, Occasion title में “शुभ विवाह” और Hosted by में परिवारों के नाम लिखें। शादी की तारीख, समय और जगह अलग से भरें। Personal message में आप यह पंक्ति लिख सकते हैं।',
        example: 'हमारे बच्चों के विवाह पर आप सपरिवार पधारें और नवदंपती को अपना आशीर्वाद दें।'
      },
      {
        title: 'हल्दी, मेहंदी और संगीत का समय अलग रखें',
        body: 'Details में Event schedule खोलें। हर रस्म के लिए उसका नाम, तारीख, समय और जगह भरें। ज़रूरत हो तो Add an event चुनें। आप अधिकतम चार अतिरिक्त कार्यक्रम जोड़ सकते हैं। जो रस्में आपके कार्यक्रम में नहीं हैं, उन्हें Remove से हटा दें।',
        example: 'हल्दी • [तारीख], सुबह १० बजे • [स्थान]\nमेहंदी • [तारीख], शाम ४ बजे • [स्थान]\nसंगीत • [तारीख], शाम ७ बजे • [स्थान]'
      },
      {
        title: 'सिर्फ़ रिसेप्शन का निमंत्रण कैसे लिखें?',
        body: 'शुरुआत में ही बताएं कि आप मेहमानों को विवाह के बाद के स्वागत समारोह में बुला रहे हैं। समारोह और भोजन का समय अलग-अलग लिखें।',
        example: 'हमारे विवाह की खुशी में आयोजित स्वागत समारोह में आप सपरिवार सादर आमंत्रित हैं।\n[तारीख] को [स्थान, शहर] में शाम [समय] बजे आपका इंतज़ार रहेगा। भोजन [समय] बजे से होगा।\nसप्रेम, [नाम]'
      },
      {
        title: 'जन्मदिन या गृह प्रवेश का न्योता',
        body: 'जन्मदिन के लिए बच्चे का नाम और केक काटने का समय लिखें। गृह प्रवेश में पूजा और भोजन का समय अलग से बताएँ। नीचे दिए गए दोनों संदेशों में से अपने कार्यक्रम वाला हिस्सा चुनें और कोष्ठक में अपनी जानकारी भरें।',
        example: '[नाम] के जन्मदिन की खुशी में आप सपरिवार आमंत्रित हैं। [तारीख] को [स्थान] पर मिलते हैं। केक शाम [समय] बजे काटेंगे।\n\nहमारे नए घर में आपका स्वागत है। [तारीख] को [स्थान] पर सुबह [समय] बजे गृह प्रवेश की पूजा और दोपहर [समय] बजे भोजन रखा है। ज़रूर पधारें।'
      },
      {
        title: 'भेजने से पहले पूरा वीडियो देखें',
        body: 'Music & photo में चाहें तो तस्वीर और संगीत चुनें। Play preview से पूरा वीडियो मुफ़्त में देखें। नामों की मात्राएँ, तारीख और पता जाँचें। कोई पंक्ति पढ़ने में मुश्किल हो तो उसे छोटा करें। अंतिम वीडियो खरीदने के लिए Buy HD video चुनें। भुगतान की पुष्टि के बाद वीडियो तैयार होने पर My video orders से MP4 डाउनलोड करें और WhatsApp पर भेजें।'
      }
    ],
    templates: ['hindi-royal', 'little-party', 'house']
  },
  'birthday-invitation-wording': {
    lang: 'en-IN',
    title: 'Birthday Invitation Messages for Kids, Teens and Adults',
    label: 'Birthday invitation messages',
    heading: 'Birthday invitation wording for every age',
    intro: 'Write a birthday invitation that tells guests when to arrive, what to bring and how to reply. Pick an example and fill in the details for your party.',
    sections: [
      {
        title: 'First birthday with family',
        body: 'A first birthday often fits around a nap. Mention the cake time so relatives who can only stay for a little while know when to come. If you want a family photograph, give it a time too.',
        example: '[Name] is turning one! We’d love you to join us for lunch at [venue, city] on [date] from noon.\nFamily photo at 12.30 pm and cake at 1 pm.\nWith love, [hosts]'
      },
      {
        title: 'A school birthday party for children',
        body: 'Tell parents whether they should stay and whether food is included. Give a clear end time, and ask about food allergies in a private reply. Send the exact pickup point directly to attending families.',
        example: 'Join us for games and cake as [name] turns [age]!\n[Date], 4 to 6 pm at [venue]. One parent is welcome to stay. We’ll serve snacks.\nPlease reply by [date] and message me privately about any food allergies.'
      },
      {
        title: 'A teenager’s activity party',
        body: 'For a booked activity, give the meeting point and check-in time before the start time. Mention anything the venue requires, such as socks or sports shoes, after confirming it with the venue.',
        example: 'Let’s go bowling for [name]’s 16th birthday!\nMeet at [venue entrance] on [date] by 3.45 pm. Our lane is booked from 4 pm. Please bring socks.\nPickup at the same entrance at 6 pm. Can you confirm by [date]?'
      },
      {
        title: 'A dinner with friends',
        body: 'Use the birthday person’s own voice for an informal dinner. If the restaurant needs final numbers, give friends a reply date a little earlier than your booking deadline.',
        example: 'I’m turning [age] and I’d love to spend the evening with you. Join me for dinner at [restaurant, area] on [date] at [time].\nCan you let me know by [date] so I can confirm our table?'
      },
      {
        title: 'A surprise 60th birthday',
        body: 'Put the surprise warning at the top of the WhatsApp message and double-check the recipients. In the video, use the time guests should arrive. Share the guest of honour’s arrival time in the private chat.',
        example: 'Please keep this a surprise! We’re celebrating [name]’s 60th birthday on [date] at [venue].\nPlease be seated by 6.30 pm. [Name] arrives at 7 pm.\nReply only to [organiser] and please wait until after the party to post photos.'
      }
    ],
    templates: ['birthday-dream', 'little-party', 'birthday-royal']
  }
};

module.exports = {guides};
