'use strict';

// Each brief is keyed by the stable design ID. Keep sample couples, prices and
// delivery times out of the copy so live template and checkout data stay authoritative.
const briefs = {
  'royal-vows': [
    'Create a royal wedding invitation video with a formal welcome from both families and separate timings for the haldi, mehndi and sangeet.',
    'Use the main date for the wedding. Add the day and time to each earlier function so a guest can tell which evening to keep free.',
    ['Couple and family names', 'Dates of the pre-wedding functions', 'Wedding venue and arrival time']
  ],
  'blush-bloom': [
    'Pair a favourite photo with a short note from the two of you in a floral wedding invitation video for friends and family.',
    'Try a personal opening such as “We met in Pune, and we’d love you to be there when we tie the knot.” Keep the city and venue in the schedule too.',
    ['A photo you both like', 'A line about your story', 'Ceremony date and address']
  ],
  'emerald-elegance': [
    'Make an emerald wedding video invitation with your names in Hindi and a clear programme for guests attending several functions.',
    'If relatives know the venue by a local name, include it with the name on the sign outside. Check both names in the preview on a phone.',
    ['Names in the preferred script', 'Function timings', 'Venue name and landmark']
  ],
  'heritage-wedding': [
    'Bring both families into a Gujarati wedding invitation video, from the opening welcome to the last celebration on the programme.',
    'The main date, time and venue share a scene in this design. Keep the address short and send a map pin with the finished video.',
    ['Family welcome', 'Order of celebrations', 'Short wedding address']
  ],
  'garden-wedding': [
    'Create a floral invitation for a garden wedding with the couple’s names, a Marathi welcome and clear directions to the ceremony.',
    'A resort may have several lawns. Include the garden name or entrance where guests should meet, especially if dinner is in a different hall.',
    ['Names of the couple', 'Garden or lawn entrance', 'Dinner location and time']
  ],
  nikah: [
    'Invite your family to the nikah with a personal message in Urdu and separate details for the mehndi and walima if you are hosting both.',
    'Read the invitation once for each group of guests. Remove any function from the schedule that the recipients are not attending.',
    ['Couple’s names in Urdu', 'Nikah time and venue', 'Walima details if included']
  ],
  'ring-affair': [
    'Make a floral engagement invitation video for your ring ceremony. Add a couple portrait, a note from the hosts and the exchange time.',
    'If a welcome lunch comes first, give it its own time. Guests can then plan to arrive before the rings are exchanged.',
    ['Couple portrait', 'Welcome or lunch time', 'Ring ceremony time and place']
  ],
  'golden-promise': [
    'Create a classic sagai invitation with a Hindi greeting, both families’ names and the details of your engagement celebration.',
    'Put the couple’s first names on the cover and use the host line for the two family names. This keeps long surnames easy to read.',
    ['First names', 'Family names for the welcome', 'Sagai venue and date']
  ],
  'enchanted-rings': [
    'Invite friends to an evening engagement party with a video that sets out the ring exchange, dinner plans and where to RSVP.',
    'Use a specific reply date in the closing line, such as “Please reply to Neha by 8 May.” This helps the hosts confirm the dinner count.',
    ['Party start time', 'Ring exchange and dinner schedule', 'RSVP name and deadline']
  ],
  'birthday-dream': [
    'Make a playful birthday video invitation with your child’s name, a favourite photo and the exact time to join the cake cutting.',
    'Give parents the party end time as well as the start. If children need a change of clothes for an activity, mention it in the message.',
    ['Birthday name and age', 'Cake cutting time', 'Party address and pick-up time']
  ],
  'little-party': [
    'Create a pastel birthday invite in Hindi for a small family party. Add a nickname, a warm message and directions to the celebration.',
    'Use the name everyone calls the birthday child in the opening. A short closing request for the number of adults and children helps with food planning.',
    ['Child’s nickname', 'Building and flat number', 'Contact for confirming attendance']
  ],
  'birthday-royal': [
    'Celebrate a milestone birthday with a royal video invitation for a dinner, a family gathering or a surprise party.',
    'For a surprise, put the guests’ arrival time on the invitation. Ask everyone to be seated before the guest of honour arrives.',
    ['Name and milestone', 'Guest arrival time', 'Dinner venue and host contact']
  ],
  'little-miracle': [
    'Invite loved ones to a pastel baby shower with a note for the parents-to-be, a photo and the details of your afternoon gathering.',
    'If a friend is organising the shower, use their name and number for replies so the parents can enjoy the day.',
    ['Parents’ preferred names', 'Shower venue and time', 'Organiser’s RSVP details']
  ],
  'moon-and-stars': [
    'Make a moon and stars baby shower invitation video with a wish for the little one and a plan for an evening of family games.',
    'Try a request such as “Bring a wish for the baby to read one day.” Tell guests whether they should bring a written note.',
    ['Welcome for the parents', 'Games or activities', 'Anything guests should bring']
  ],
  'godh-bharai': [
    'Create a traditional Hindi baby shower invitation for a godh bharai, with a blessing from the hosts and timings for the family meal.',
    'If the ceremony and lunch are in different rooms, name both in the schedule. Include the floor for anyone arriving directly for lunch.',
    ['Mother-to-be’s name', 'Ceremony hall and time', 'Lunch arrangements']
  ],
  'date-in-bloom': [
    'Announce your wedding date with a floral save the date video. A favourite couple photo, the city and the date are enough to get started.',
    'If you are still choosing a venue, give the city and add “Formal invitation to follow.” Replace any sample address before sharing.',
    ['Couple photo and names', 'Wedding date', 'City or destination']
  ],
  'mark-the-date': [
    'Give travelling guests an early heads-up with a save the date invitation for your wedding weekend and the dates to keep free.',
    'For a two-day celebration, write the full date range in the message. Use the main date field for the ceremony itself.',
    ['Wedding weekend dates', 'Destination and nearest city', 'Contact for travel queries']
  ],
  reception: [
    'Welcome guests to your wedding reception with a video invitation that gives the couple’s names, the greeting time and dinner details.',
    'For a reception-only invitation, lead with “Join us for our wedding reception” and use the date of the reception even if the wedding was earlier.',
    ['Newlyweds’ names', 'Reception date and opening time', 'Banquet hall and dinner time']
  ],
  mehndi: [
    'Plan a mehndi night with a Hindi video invitation for henna, music and dancing. Tell guests when the artists will be ready.',
    'If you have limited slots for henna, put the start and finish times in one schedule entry so friends know when to come.',
    ['Mehndi time window', 'Music or dance plans', 'Venue and dress theme']
  ],
  haldi: [
    'Create a sunny haldi ceremony invitation with the family welcome, the morning programme and a short note about what to wear.',
    'If guests will join in applying haldi, suggest clothes they are happy to get turmeric on. Mention a colour theme only if you have one.',
    ['Name of the guest of honour', 'Haldi start time and venue', 'Clothing or colour request']
  ],
  roka: [
    'Introduce the two families with a floral roka invitation video for a private gathering, a blessing and a meal together.',
    'For a gathering at home, include the house number and the nearest gate. Put the host’s number at the end for guests who need directions.',
    ['Names of both families', 'Roka date and time', 'House number and landmark']
  ],
  anniversary: [
    'Turn a favourite memory into a wedding anniversary invitation. Add a couple photo and invite friends to celebrate another year together.',
    'Try one detail from the wedding day in the welcome, such as the city where you met your guests all those years ago.',
    ['Couple’s names', 'Year or memory to share', 'Celebration date and place']
  ],
  naming: [
    'Invite family to a baby naming ceremony with a gentle video message from the parents and the time of the name reveal.',
    'Keeping the name a surprise? Use “Our little one” on the cover and check the closing scene too, since the name appears there again.',
    ['Cover title for the baby', 'Parents or hosts', 'Name reveal time and venue']
  ],
  house: [
    'Create a housewarming video invitation for your griha pravesh, with your new address and timings for the puja and meal.',
    'Use the society name, tower and flat number in the venue line. Share the visitor gate location separately alongside the MP4.',
    ['House or flat number', 'Society name and visitor gate', 'Puja and meal timings']
  ],
  mundan: [
    'Gather family for your child’s mundan ceremony with a Hindi invitation that explains where to meet and when to join the blessings.',
    'If the ceremony is at a temple and the meal is at home, add a separate entry for each place so guests can follow the plan.',
    ['Child’s name', 'Meeting point and time', 'Location after the ceremony']
  ],
  thread: [
    'Make a sacred thread ceremony invitation with a family greeting, a time for guests to arrive and the meal that follows.',
    'Give arriving guests a clear instruction such as “Please be seated by 8 am.” Place the ceremony time in a separate schedule entry.',
    ['Name of the celebrant', 'Time to be seated', 'Ceremony venue and meal details']
  ],
  inauguration: [
    'Invite customers, neighbours or colleagues to a shop or office inauguration with your business name, opening time and exact location.',
    'Use the name on the shop sign as the title. If visitors can drop in all day, include visiting hours as well as the opening ceremony time.',
    ['Business or branch name', 'Opening time and visiting hours', 'Street address and contact']
  ],
  retirement: [
    'Honour a colleague with a retirement farewell video invitation. Share a memory from their career and invite the team to a send-off.',
    'If guests can contribute a message or photo for a keepsake, include a submission date and the organiser’s contact in the invitation.',
    ['Colleague’s preferred name', 'Farewell venue and time', 'Contact for tributes']
  ],
  annaprashan: [
    'Celebrate your baby’s first rice ceremony with an annaprashan invitation video that brings the family together for blessings and lunch.',
    'For relatives unfamiliar with the name, use “Our little one’s first rice ceremony” in the welcome and keep “Annaprashan” as the title.',
    ['Baby’s name or nickname', 'First feeding time', 'Family lunch venue']
  ],
  cradle: [
    'Share a cradle ceremony video invitation with a message from the family, the baby’s photo and the time guests can come to visit.',
    'If you are welcoming guests in small groups, give each group a clear visiting window and a contact for changes.',
    ['Family welcome', 'Cradle ceremony address', 'Preferred visiting hours']
  ],
  'rajput-saga': [
    'Create a Rajasthani wedding invitation video with a palace setting, a Hindi family welcome and a programme for a multi-day celebration.',
    'For a destination wedding, give guests the city as well as the palace or hotel name. Add a meeting point for any shared transport.',
    ['Couple and hosts', 'Function dates and locations', 'Destination and guest meeting point']
  ],
  'bengali-shubho': [
    'Share a Bengali wedding invitation with a Shubho Bibaho greeting and clear dates for the wedding and bou bhaat.',
    'If the two families host celebrations at different addresses, include the locality in each entry. Check the Bengali spellings with both hosts.',
    ['Couple’s names in Bengali', 'Wedding date and address', 'Bou bhaat details if planned']
  ],
  'punjabi-phulkari': [
    'Bring your Punjabi wedding plans together in a festive video invite with family greetings, the sangeet programme and ceremony details.',
    'If you are planning a family dance, put a meeting time for performers in a separate message so the invitation stays clear for all guests.',
    ['Family greeting', 'Sangeet time and place', 'Wedding day arrival details']
  ],
  'tamil-temple': [
    'Create a Tamil wedding invitation video with the muhurtham time, the name of the wedding hall and a welcome for family and friends.',
    'When a ceremony has a time window, enter the arrival time in the main time field and the full muhurtham window in a schedule entry.',
    ['Names as written in Tamil', 'Muhurtham date and time range', 'Mandapam name and locality']
  ],
  'south-indian': [
    'Personalise a South Indian wedding video invitation with a Telugu greeting, the couple’s names and the schedule for guests joining the festivities.',
    'For a late-night ceremony, write the calendar date next to the muhurtham time. The reception may be on the previous evening.',
    ['Couple’s names in Telugu', 'Muhurtham date and time', 'Reception hall and address']
  ],
  'christian-garden': [
    'Invite loved ones to a Christian wedding with a floral video showing the church service time and where to join the reception afterwards.',
    'Name the church and reception venue separately. If guests have a journey between them, mention when the reception doors open.',
    ['Church name and parish', 'Service date and time', 'Reception address and opening time']
  ],
  'nikah-noor': [
    'Create a Muslim wedding video invitation with an Urdu welcome and the times and addresses for the nikah and walima.',
    'For a walima on another day, write the full date with the venue in its own entry. Ask a family member to check the Urdu text in the preview.',
    ['Couple and host names', 'Nikah address and time', 'Walima date and location']
  ],
  'hindi-royal': [
    'Write a Shubh Vivah invitation in Hindi with a short blessing, a family introduction and the wedding day programme in one video.',
    'Use a short line like “सपरिवार पधारें” if the invitation extends to the whole family. Preview the names to check vowel marks and line breaks.',
    ['Names in Devanagari', 'Welcome from the family', 'Wedding date and programme']
  ],
  'gujarati-ganesh': [
    'Make a Gujarati lagna invitation video with a family welcome, a pithi gathering and the times and venues for the wedding celebrations.',
    'Use the terms your family uses at home. You can change the event title from Haldi to Pithi and give that gathering its own address.',
    ['Family names in Gujarati', 'Pithi time and place', 'Lagna venue and date']
  ],
  'marathi-mangal': [
    'Invite relatives to a Marathi wedding with the couple’s names, an invitation from the hosts and a clear lagna muhurta.',
    'If you plan to welcome guests for breakfast, give it a separate start time. Keep the lagna muhurta visible in the wedding details.',
    ['Marathi family welcome', 'Lagna muhurta', 'Hall name and meal arrangements']
  ],
  'buddhist-mandala': [
    'Create a Buddhist wedding video invitation with a message from the couple, details of the gathering and an invitation to the reception.',
    'If the venue has guidance for visitors, use one short sentence from the hosts to tell first-time guests what to expect on arrival.',
    ['Message from the couple', 'Ceremony location and arrival time', 'Visitor guidance if needed']
  ],
  'hindu-mandap': [
    'Make a Hindu wedding invitation video with a welcome to the mandap and a schedule for the baraat, varmala and pheras.',
    'If the baraat starts away from the wedding venue, give its departure point and time in a separate entry for guests joining the procession.',
    ['Baraat meeting point', 'Varmala or pheras timing', 'Mandap location']
  ],
  mayra: [
    'Bring relatives together for a Mayra ceremony with a Rajasthani video invite that names the family, gathering time and venue.',
    'If relatives will arrive together, include where to assemble before the welcome. Use the host line to identify which family is inviting guests.',
    ['Host family', 'Mayra gathering point', 'Welcome time and address']
  ],
  chandla: [
    'Create a Gujarati Chandla Vidhi invitation for the two families, with a greeting from the hosts and details of the ceremony.',
    'When the ceremony is part of a larger gathering, put Chandla Vidhi in the title and add its time separately from the lunch or dinner.',
    ['Couple and hosts', 'Vidhi time', 'Venue and meal details']
  ],
  kanku: [
    'Invite family to a Kanku Pagla celebration in Gujarati with a personal welcome, the date and directions to the family home.',
    'If you are meeting someone at the entrance, specify the gate or building lobby where guests should gather before going upstairs.',
    ['Names for the welcome', 'Gathering time', 'Building entrance and flat number']
  ],
  jal: [
    'Share a Gujarati Jal Vidhi invitation video that tells relatives where to gather, when the ceremony begins and who to contact.',
    'For an early start, include the weekday and morning time together in the schedule. Mention any onward journey in the welcome message.',
    ['Host contact', 'Day and time of Jal Vidhi', 'Meeting point and next stop']
  ],
  sakharpuda: [
    'Celebrate a Marathi engagement with a Sakharpuda video invitation that introduces both families and gives the ceremony and meal times.',
    'Ask both families how they would like to be introduced in Marathi. Add their names to the host line and keep the couple on the cover.',
    ['Names of the couple', 'Family introduction in Marathi', 'Sakharpuda date and venue']
  ],
  'gol-dhana': [
    'Make a Gol Dhana video invitation for a Gujarati engagement with a note from both families and the plan for the celebration.',
    'If some guests are unfamiliar with the occasion, add “Join us for our engagement” under the traditional title.',
    ['Couple’s names', 'Engagement date and time', 'Venue and RSVP details']
  ],
  'baat-pakki': [
    'Announce a Baat Pakki gathering with an Urdu invitation video, a note from the families and a time to celebrate the couple.',
    'A simple “Please join our families for tea” lets guests know the kind of gathering you are hosting. Add the expected arrival time.',
    ['Family names', 'Gathering date and time', 'Address and host number']
  ],
  seemantham: [
    'Welcome family to a Seemantham with a Tamil video invitation featuring the mother-to-be’s name and the morning programme.',
    'If you are hosting a valaikappu as well, give each gathering its own title and time. Guests can then plan which part to join.',
    ['Mother-to-be’s preferred name', 'Seemantham timing', 'Additional gatherings and venue']
  ],
  simant: [
    'Invite loved ones to Simant Sanskar with a pastel Gujarati video, a blessing for the parents and the family gathering details.',
    'If grandparents are hosting, let them sign the welcome in their own words. Include a contact who can help visitors find the venue.',
    ['Names of the parents', 'Greeting from the hosts', 'Venue and contact for directions']
  ],
  godh: [
    'Plan a godh bharai at home with a Hindi video invite that names the mother-to-be and tells guests when to arrive for the blessings.',
    'If relatives are organising songs or games, give them a time of their own in the programme and keep the main time for the blessings.',
    ['Name for the cover', 'Blessings and activities', 'Home address and arrival time']
  ],
  'ear-piercing': [
    'Invite close family to your child’s ear piercing ceremony with a pastel video that shares the meeting place and time for blessings.',
    'If the ceremony is private and guests will gather later, use the family gathering time and address throughout the invitation.',
    ['Child’s name', 'Time guests should arrive', 'Gathering place and contact']
  ],
  'half-saree': [
    'Create a Telugu half saree function invitation video with a family welcome, the guest of honour’s name and details of the celebration.',
    'Use the title your family prefers, such as “Langa Voni”. Add the meal time separately if some guests will arrive later.',
    ['Guest of honour’s name', 'Preferred occasion title', 'Function hall and time']
  ],
  announcement: [
    'Turn family news into a short video announcement with a favourite photo, a personal headline and a message for the people closest to you.',
    'If you are gathering to share the news, save the reveal for the day itself. Give guests the meeting place and time in the invitation.',
    ['Headline for the news', 'Names to sign the message', 'Photo or personal note']
  ],
  dhoti: [
    'Invite family to a dhoti ceremony with a Telugu video featuring the celebrant’s name, the family greeting and the day’s programme.',
    'If you are combining the ceremony with a birthday or family lunch, name both events and give each its own start time.',
    ['Celebrant’s name', 'Dhoti ceremony time and venue', 'Any additional celebration']
  ],
  dhund: [
    'Share a Dhund Utsav video invitation for your little one’s first Holi with a Hindi welcome and details of the family gathering.',
    'If you are planning to play with colours afterwards, tell guests when that begins so they can choose what to wear.',
    ['Child and host names', 'Dhund gathering time', 'Venue and Holi plans']
  ],
  chhathi: [
    'Welcome relatives to a Chhathi ceremony with a video message from the family, a blessing for the newborn and a time to visit.',
    'If the baby’s name is still a surprise, use a family greeting as the cover title. Give guests one contact for arranging their visit.',
    ['Greeting from the parents', 'Visiting time and address', 'Contact for visitors']
  ],
  upnayan: [
    'Create an Upnayan Sanskar video invitation in Hindi for guests joining the sacred thread ceremony and family blessings.',
    'When the programme spans two days, put the date next to each part of the ceremony. Reserve the main date for the Upnayan itself.',
    ['Name for the opening', 'Dates of the programme', 'Upnayan venue and time']
  ],
  'divine-light': [
    'Invite loved ones to a Ganesh pooja at home with a Hindi video featuring your family’s welcome, the pooja time and your address.',
    'If guests are coming straight for aarti, give its start time separately so they know when to arrive.',
    ['Host family’s name', 'Pooja and aarti timings', 'House number and landmark']
  ],
  'festive-glow': [
    'Plan a Diwali get-together with an English video invitation that tells friends when to drop in for sweets, games or dinner.',
    'For an open house, write “Drop in any time between 5 and 8 pm” so guests know they can arrive at their convenience.',
    ['Date and visiting hours', 'Party venue', 'Dinner RSVP contact']
  ],
  janmashtami: [
    'Bring family together for Krishna Janmashtami with a Hindi invitation video for your bhajan evening or midnight celebration.',
    'If the celebration runs past midnight, spell out both dates so guests arrive on the right evening.',
    ['Evening start time', 'Main celebration time', 'Temple or home address']
  ],
  'rath-yatra': [
    'Help friends join your Rath Yatra group with a video invitation that gives the meeting point, gathering time and a local contact.',
    'Choose a fixed landmark for the meeting point so guests can find each other even if the procession moves ahead.',
    ['Gathering time', 'Meeting landmark', 'Group coordinator’s number']
  ],
  teej: [
    'Gather friends for a Teej celebration with a Hindi video invite that shares your plans for mehndi, music or a festive lunch.',
    'If you have a colour theme, make it welcoming with a line like “Wear a touch of green if you like.”',
    ['Host’s name', 'Activity timings', 'Venue and dress theme']
  ],
  onam: [
    'Invite friends and neighbours to celebrate Onam with a video that shares your pookalam plans, sadya timings and venue.',
    'If the sadya has more than one sitting, include the time for your guests and ask how many people will attend.',
    ['Pookalam gathering time', 'Sadya venue and sitting', 'Headcount deadline']
  ],
  ganesh: [
    'Create a Marathi Ganesh Chaturthi invitation video to welcome family and friends for Ganpati darshan and aarti.',
    'For a celebration over several days, list the dates guests can visit and mention any change in the evening aarti time.',
    ['Darshan dates', 'Aarti schedule', 'Address or mandal name']
  ],
  mata: [
    'Invite family and neighbours to Mata Ki Chowki with a Hindi video sharing the venue, bhajan timings and a personal welcome.',
    'If you are serving prasad after the bhajans, include a short line inviting everyone to stay.',
    ['Host family', 'Chowki start time', 'Hall name and floor']
  ],
  akhand: [
    'Share a Punjabi Akhand Path invitation video with the sangat, including the start date, bhog time and gurdwara address.',
    'Give the start and bhog their own dates and times so guests can plan which gathering to attend.',
    ['Path commencement', 'Bhog date and time', 'Gurdwara name and locality']
  ],
  pooja: [
    'Make a family pooja invitation video in Hindi with the name of the occasion, a short blessing and directions to the venue.',
    'Use the specific name of the pooja in the opening line so relatives recognise the occasion immediately.',
    ['Name of the pooja', 'Date and arrival time', 'Venue and directions']
  ],
  diwali: [
    'Welcome relatives for Diwali with a Hindi video invitation that pairs a family greeting with the timings for Lakshmi pooja and dinner.',
    'Put the invitation in the first line so relatives know you are asking them to join you as well as wishing them a happy Diwali.',
    ['Family greeting', 'Lakshmi pooja time', 'Dinner venue']
  ],
  'anniversary-gold': [
    'Celebrate 50 years of marriage with a golden anniversary video invitation featuring the couple’s names, a favourite photo and party details.',
    'Pair the wedding year with a memory the couple often shares to give the family’s welcome a personal touch.',
    ['Couple’s names', 'Wedding year or milestone', 'Celebration time and venue']
  ],
  'roka-punjabi': [
    'Announce a Punjabi roka with a video invitation that introduces the couple, welcomes both families and shares the ceremony details.',
    'Ask both families to check the spellings of names in Gurmukhi before sharing the invitation on WhatsApp.',
    ['Couple’s names', 'Hosting families', 'Roka time and venue']
  ],
  'reception-luxe': [
    'Invite guests to an evening wedding reception with a video featuring the newlyweds’ names, a dinner invitation and venue details.',
    'If the venue has several lawns or halls, name the exact one and add the closest entrance for guests arriving after dark.',
    ['Newlyweds’ names', 'Reception and dinner timings', 'Hall or lawn and entrance']
  ]
};

function designCopy(t) {
  if (!Object.hasOwn(briefs, t.id)) {
    return {
      intro: `Create a personalised ${t.category} video invitation with ${t.name}. Add your own welcome, event date and venue.`,
      tip: 'Play the preview on your phone and check the spelling of names, dates and directions before ordering.',
      checklist: ['Names and greeting', 'Event date and time', 'Venue and contact details']
    };
  }
  const [intro, tip, checklist] = briefs[t.id];
  return { intro, tip, checklist: [...checklist] };
}

module.exports = { designCopy };
