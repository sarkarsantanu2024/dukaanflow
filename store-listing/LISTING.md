# Halkhata: Google Play store listing

Paste each block into Play Console → Grow users → Store presence → Main store listing.
English (en-IN) is the default listing. Add Hindi (hi-IN) and Bengali (bn-BD / bn-IN)
under "Manage translations → Add your own translations".

Limits Play enforces: app name 30 characters, short description 80, full description 4,000.
Every block below is inside them (checked 2026-12-23: names 30/30/28, short 72/64/69,
full ~2,500 each). The images are rebuilt by `python scripts/store-listing.py`.

## Graphics (same folder as this file)

| Play field | File | Size |
|---|---|---|
| App icon | `icon-512.png` | 512 × 512 |
| Feature graphic | `feature-graphic-en.png` (`-hi`, `-bn` for the translations) | 1024 × 500 |
| Phone screenshots (upload in this order) | `screenshots/en/01…05` (`hi/`, `bn/` for the translations) | 1080 × 1920 |

## Other fields Play asks for

| Field | Value |
|---|---|
| App category | Business |
| Tags | Business, Productivity, Finance |
| Contact email | (your support email) |
| Website | https://halkhata.nexvoratechnologies.co.in |
| Privacy policy | https://halkhata.nexvoratechnologies.co.in/privacy |
| Account deletion URL (Data safety) | https://halkhata.nexvoratechnologies.co.in/delete-account |

## App content forms (Policy → App content)

Answer these exactly as below. They match the privacy policy at /privacy; a
form that disagrees with the policy is a common reason for rejection.

**App access:** "All or some functionality is restricted". Before submitting,
open the app yourself, tap *New shop*, and make a shop called "Play Review"
with a mobile number and PIN you keep only for Google. Then give Google:

```
Open the app and tap "I already have a shop".
Mobile number: <the number you used>
PIN: <the 6-digit PIN>
The shop opens with a free trial; every feature is available.
Reviewers can also open their own shop from "New shop" with any name, mobile number and PIN.
```

**Ads:** No, the app does not contain ads.

**Content rating questionnaire:** category *Utility, Productivity, Communication
or Other*. Violence, sexual content, language, drugs, gambling: all No. "Shares
the user's physical location with other users": **Yes** (a customer's delivery
location is shown to the shop). "Allows purchase of digital goods": No.

**Target audience:** 18 and over only. Not designed for children.

**News app:** No. **Health app:** No. **Government app:** No.

**Financial features:** the app does not lend money, hold money, move money or
offer investments. The khata is a record the shopkeeper keeps, and UPI payments
happen in the customer's own UPI app. Choose "My app doesn't provide any
financial features".

**Data safety:**

- Collects data: **Yes**. Shared with third parties: **No** (hosting, push
  and the AI helpers are service providers acting for Halkhata, which Play
  does not count as sharing).
- Encrypted in transit: **Yes**. Users can ask for deletion: **Yes**, at
  https://halkhata.nexvoratechnologies.co.in/delete-account and in the app
  (Menu → Delete my shop).

| Data type | Collected | Required? | Purpose |
|---|---|---|---|
| Personal info → Name | Yes | Required | App functionality, Account management |
| Personal info → Phone number | Yes | Required | App functionality, Account management |
| Personal info → Address | Yes | Optional | App functionality |
| Location → Precise location | Yes | Optional | App functionality |
| Financial info → Purchase history (orders, sales, khata) | Yes | Required | App functionality |
| Financial info → Other financial info (shop's UPI ID) | Yes | Optional | App functionality |
| Photos and videos → Photos | Yes | Optional | App functionality |
| Audio → Voice or sound recordings | Yes, processed ephemerally | Optional | App functionality |
| Device or other IDs (notification subscription) | Yes | Optional | App functionality |

Everything else (email, contacts, messages, web history, health, app activity,
crash logs): not collected.

---

## English (en-IN): default

### App name

```
Halkhata: Shop Billing & Khata
```

### Short description

```
QR orders, counter billing, digital khata and stock for your local shop.
```

### Full description

```
Halkhata is a shop management app for local businesses in India: kirana and grocery stores, sweet shops, meat and fish shops, stationery and xerox shops, flower and puja shops, roll and momo corners, cafés and home kitchens.

Take your regular customers' orders ahead through your QR code, bill walk-in customers in a few taps, and keep your khata, stock and daily takings in one place. Customers pay you directly, in cash or to your own UPI. Halkhata takes no commission on your orders.

Your own online store, opened with a QR code
• Customers scan your QR code and order in English, Hindi or Bengali, with no app or sign-up
• Home delivery or pickup, with your own delivery charge and minimum order
• Out-of-stock items are hidden automatically
• Post a notice for holidays, offers or delivery changes
• Table numbers for cafés and restaurants

Never miss an order
• Every new order rings and is read aloud in your language until you open it
• Short of an item? Edit the order and the customer sees the new total
• Customers are told when an order is changed, completed or cancelled

Fast counter billing
• Cash, UPI or credit on every sale
• The bill opens straight in the customer's WhatsApp chat, as a clean PDF in their language
• GST bills, and receipts on a Bluetooth thermal printer
• Helpers can sell at the counter with their own PIN

Digital khata for customer credit
• Every customer's udhaar, always added up and up to date
• See who has owed the longest and send a payment reminder on WhatsApp
• Share a full account statement as a PDF
• Unpaid orders are added to the khata automatically

Items and stock
• Add items by speaking, typing or photographing the packet
• 650+ ready-made items for your kind of shop, named in English, Bengali and Hindi
• Sell by kilo, litre, packet or piece, including loose quantities like 250 g
• Stock updates with every sale; send a restock list to your supplier on WhatsApp

Daily takings
• Today's and this month's sales, split into cash, UPI and credit
• Keep track of expenses alongside earnings
• Close the cash drawer every night

Made for every shopkeeper
• English, Hindi and Bengali: you and each customer choose your own
• Items, amounts and orders are read aloud for owners who prefer listening
• Simple mode shows only billing and the khata

Your shop, your money, your data
• We never ask for your OTP, UPI PIN or bank password
• Payments never pass through Halkhata
• Export your khata as PDF or CSV at any time

Start with a 3-month free trial.
```

---

## Hindi (hi-IN)

### App name

```
Halkhata: दुकान का बिल और खाता
```

### Short description

```
लोकल दुकान के लिए QR ऑर्डर, काउंटर बिलिंग, डिजिटल खाता और स्टॉक।
```

### Full description

```
Halkhata भारत की लोकल दुकानों के लिए शॉप मैनेजमेंट ऐप है: किराना स्टोर, मिठाई की दुकान, मीट और मछली की दुकान, स्टेशनरी और ज़ेरॉक्स, फूल और पूजा सामग्री की दुकान, रोल-मोमो की दुकान, कैफ़े और होम किचन।

नियमित ग्राहकों के ऑर्डर अपने QR कोड से पहले ही लीजिए, काउंटर पर कुछ टैप में बिल बनाइए, और खाता, स्टॉक और दिन का हिसाब एक ही जगह रखिए। ग्राहक सीधे आपको भुगतान करते हैं — नकद या आपके अपने UPI में। Halkhata आपके ऑर्डर पर कोई कमीशन नहीं लेता।

QR कोड से खुलने वाली आपकी अपनी ऑनलाइन दुकान
• ग्राहक QR कोड स्कैन करके अंग्रेज़ी, हिंदी या बांग्ला में ऑर्डर देते हैं — न ऐप, न साइन-अप
• होम डिलीवरी या दुकान से पिकअप, अपने डिलीवरी चार्ज और न्यूनतम ऑर्डर के साथ
• जो खत्म है, वह अपने आप छिप जाता है
• छुट्टी, ऑफ़र या डिलीवरी की जानकारी नोटिस में दीजिए
• कैफ़े और रेस्टोरेंट के लिए टेबल नंबर

कोई ऑर्डर न छूटे
• हर नया ऑर्डर घंटी बजाता है और आपकी भाषा में बोलकर बताता है — जब तक आप खोल न लें
• कोई सामान कम है? ऑर्डर बदलिए, ग्राहक को नया कुल दिख जाता है
• ऑर्डर बदलने, पूरा होने या रद्द होने पर ग्राहक को बताया जाता है

काउंटर पर तेज़ बिलिंग
• हर बिक्री पर नकद, UPI या उधार
• बिल सीधे ग्राहक की व्हाट्सएप चैट में खुलता है, उसकी भाषा में साफ़ PDF के रूप में
• GST बिल, और ब्लूटूथ थर्मल प्रिंटर पर रसीद
• हेल्पर अपने PIN से काउंटर पर बिक्री कर सकते हैं

ग्राहकों के उधार के लिए डिजिटल खाता
• हर ग्राहक का उधार — हमेशा जुड़ा हुआ, हमेशा अपडेट
• किसका उधार सबसे पुराना है देखिए, और भुगतान की याद व्हाट्सएप पर भेजिए
• पूरे हिसाब का स्टेटमेंट PDF में भेजिए
• बिना भुगतान वाले ऑर्डर अपने आप खाते में जुड़ जाते हैं

सामान और स्टॉक
• बोलकर, लिखकर या पैकेट की फ़ोटो से सामान जोड़िए
• आपकी दुकान के हिसाब से 650+ तैयार सामान, अंग्रेज़ी, बांग्ला और हिंदी में नाम के साथ
• किलो, लीटर, पैकेट या पीस — 250 ग्राम जैसी खुली मात्रा में भी बिक्री
• हर बिक्री के साथ स्टॉक अपने आप बदलता है; माल की लिस्ट सप्लायर को व्हाट्सएप पर भेजिए

दिन का हिसाब
• आज की और इस महीने की बिक्री — नकद, UPI और उधार में बँटी हुई
• कमाई के साथ खर्च का भी हिसाब
• हर रात कैश मिलाकर बंद

हर दुकानदार के लिए
• अंग्रेज़ी, हिंदी और बांग्ला — आप और हर ग्राहक अपनी भाषा चुनते हैं
• सामान, रकम और ऑर्डर बोलकर सुनाता है — जिन्हें सुनना आसान लगे, उनके लिए
• आसान मोड में सिर्फ़ बिक्री और खाता

आपकी दुकान, आपका पैसा, आपका डेटा
• हम कभी आपका OTP, UPI पिन या बैंक पासवर्ड नहीं माँगते
• पैसा Halkhata के पास से होकर नहीं जाता
• कभी भी अपना खाता PDF या CSV में निकाल लीजिए

3 महीने के मुफ़्त ट्रायल से शुरू कीजिए।
```

---

## Bengali (bn)

### App name

```
Halkhata: দোকানের বিল ও খাতা
```

### Short description

```
স্থানীয় দোকানের জন্য QR অর্ডার, কাউন্টারে বিল, ডিজিটাল খাতা আর স্টক।
```

### Full description

```
Halkhata ভারতের স্থানীয় দোকানের জন্য শপ ম্যানেজমেন্ট অ্যাপ: মুদি ও কিরানা দোকান, মিষ্টির দোকান, মাছ-মাংসের দোকান, স্টেশনারি ও জেরক্স, ফুল ও পুজোর দোকান, রোল-মোমোর দোকান, ক্যাফে আর বাড়ির রান্না।

নিয়মিত খদ্দেরদের অর্ডার আপনার QR কোডে আগেই নিন, কাউন্টারে কয়েক ট্যাপে বিল করুন, আর খাতা, স্টক আর দিনের হিসাব এক জায়গায় রাখুন। গ্রাহক টাকা দেন সরাসরি আপনাকে — নগদে বা আপনার নিজের UPI-তে। Halkhata আপনার অর্ডারে কোনও কমিশন নেয় না।

QR কোডে খোলে আপনার নিজের অনলাইন দোকান
• গ্রাহক QR কোড স্ক্যান করে ইংরেজি, হিন্দি বা বাংলায় অর্ডার দেন — অ্যাপ বা সাইন-আপ লাগে না
• হোম ডেলিভারি বা দোকান থেকে নেওয়া — নিজের ডেলিভারি চার্জ আর ন্যূনতম অর্ডার সমেত
• যা শেষ, তা আপনা থেকেই লুকিয়ে যায়
• ছুটি, অফার বা ডেলিভারির খবর নোটিসে জানান
• ক্যাফে আর রেস্টুরেন্টের জন্য টেবিল নম্বর

কোনও অর্ডার মিস হবে না
• প্রতিটা নতুন অর্ডারে ফোন বাজে আর আপনার ভাষায় বলে শোনায় — যতক্ষণ না খুলছেন
• কোনও জিনিস কম? অর্ডার বদলান, গ্রাহক নতুন মোট দেখতে পান
• অর্ডার বদলালে, সম্পূর্ণ হলে বা বাতিল হলে গ্রাহককে জানানো হয়

কাউন্টারে দ্রুত বিল
• প্রতিটা বিক্রিতে নগদ, UPI বা বাকি
• বিল সোজা গ্রাহকের হোয়াটসঅ্যাপ চ্যাটে খোলে, তাঁর ভাষায় পরিষ্কার PDF হয়ে
• GST বিল, আর ব্লুটুথ থার্মাল প্রিন্টারে রসিদ
• হেল্পার নিজের PIN দিয়ে কাউন্টারে বিক্রি করতে পারেন

গ্রাহকের বাকির জন্য ডিজিটাল খাতা
• প্রত্যেক গ্রাহকের বাকি — সবসময় যোগ করা, সবসময় হালনাগাদ
• কে সবচেয়ে বেশি দিন বাকি রেখেছেন দেখুন, আর টাকার তাগাদা হোয়াটসঅ্যাপে পাঠান
• পুরো হিসাবের স্টেটমেন্ট PDF করে পাঠান
• টাকা না দেওয়া অর্ডার আপনা থেকেই খাতায় ওঠে

জিনিস আর স্টক
• মুখে বলে, লিখে বা প্যাকেটের ছবি তুলে জিনিস যোগ করুন
• আপনার দোকানের ধরন অনুযায়ী ৬৫০+ তৈরি জিনিস, ইংরেজি, বাংলা আর হিন্দিতে নাম সমেত
• কেজি, লিটার, প্যাকেট বা পিস — ২৫০ গ্রামের মতো খুচরো পরিমাণেও বিক্রি
• প্রতিটা বিক্রির সঙ্গে স্টক নিজে থেকেই বদলায়; মাল তোলার তালিকা সাপ্লায়ারকে হোয়াটসঅ্যাপে পাঠান

দিনের হিসাব
• আজকের আর এই মাসের বিক্রি — নগদ, UPI আর বাকিতে ভাগ করা
• আয়ের পাশাপাশি খরচের হিসাবও
• রোজ রাতে ক্যাশ মিলিয়ে বন্ধ

প্রত্যেক দোকানদারের জন্য
• ইংরেজি, হিন্দি আর বাংলা — আপনি আর প্রত্যেক গ্রাহক নিজের ভাষা বেছে নেন
• জিনিস, টাকার অঙ্ক আর অর্ডার বলে শোনায় — শুনতে যাঁর সুবিধা, তাঁর জন্য
• সহজ মোডে শুধু বিক্রি আর খাতা

আপনার দোকান, আপনার টাকা, আপনার তথ্য
• আমরা কখনও আপনার OTP, UPI পিন বা ব্যাঙ্কের পাসওয়ার্ড চাই না
• টাকা Halkhata-র হাত দিয়ে যায় না
• যে কোনও সময় খাতা PDF বা CSV-তে নামিয়ে নিন

৩ মাসের বিনামূল্যে ট্রায়াল দিয়ে শুরু করুন।
```
