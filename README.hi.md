<p align="center">
  <a href="README.ja.md">日本語</a> | <a href="README.zh.md">中文</a> | <a href="README.es.md">Español</a> | <a href="README.fr.md">Français</a> | <a href="README.md">English</a> | <a href="README.it.md">Italiano</a> | <a href="README.pt-BR.md">Português (BR)</a>
</p>

<p align="center">
  <img src="./assets/logo.png" alt="testing-os" width="280">
</p>

<div align="center">

# testing-os

[![सीआई](https://github.com/dogfood-lab/testing-os/actions/workflows/ci.yml/badge.svg)](https://github.com/dogfood-lab/testing-os/actions/workflows/ci.yml)
[![कोडकोव](https://codecov.io/gh/dogfood-lab/testing-os/graph/badge.svg)](https://codecov.io/gh/dogfood-lab/testing-os)
[![पेजेस](https://github.com/dogfood-lab/testing-os/actions/workflows/pages.yml/badge.svg)](https://dogfood-lab.github.io/testing-os/)
[![OpenSSF स्कोरकार्ड](https://api.scorecard.dev/projects/github.com/dogfood-lab/testing-os/badge)](https://scorecard.dev/viewer/?uri=github.com/dogfood-lab/testing-os)
[![OpenSSF सर्वोत्तम अभ्यास](https://www.bestpractices.dev/projects/17848/badge)](https://www.bestpractices.dev/projects/17848)
[![डॉगफूड](https://img.shields.io/endpoint?url=https://raw.githubusercontent.com/dogfood-lab/testing-os/main/indexes/badges/dogfood-lab--testing-os--cli.json)](https://dogfood-lab.github.io/testing-os/handbook/read-model/)
[![लाइसेंस: एमआईटी](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![नोड](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](package.json)

**एआई युग में परीक्षण के लिए ऑपरेटिंग सिस्टम**

*एआई-सहायक सॉफ़्टवेयर के लिए प्रोटोकॉल, साक्ष्य भंडार और शिक्षण लूप।*

<!-- version:start -->
**v1.29.0** — वर्तमान रिलीज़। इसमें क्या शामिल किया गया है, यह देखने के लिए [CHANGELOG.md](CHANGELOG.md) देखें।
<!-- version:end -->

📖 **[हैंडबुक पढ़ें →](https://dogfood-lab.github.io/testing-os/handbook/)**

</div>

---

## यह क्या है

`testing-os` आपके रिपॉजिटरी के वास्तविक परीक्षण साक्ष्य को एआई-आधारित वर्कफ़्लो में रिकॉर्ड, सत्यापित और सीखता है। इसे किसी रिपॉजिटरी पर इंगित करें, और प्रत्येक परीक्षण रन एक साक्ष्य-पुष्टि रिकॉर्ड बन जाता है जिस पर आप भरोसा कर सकते हैं - यह स्वयं-रिपोर्ट किया गया पास नहीं है।

आपको क्या मिलता है:

- **साक्ष्य-पुष्टि रिकॉर्ड।** प्रत्येक सबमिशन को वास्तविक सीआई रन से जोड़ा जाता है - प्रदाता की अपनी पहचान के माध्यम से, बिना किसी कुंजी के - इससे पहले कि इसे स्वीकार किया जाए। परिणाम एक छेड़छाड़-रोधी, केवल-जोड़ने योग्य साक्ष्य भंडार है, न कि एक सम्मान-आधारित हरी जांच।
- **एक नीति अनुबंध जिसे आप नियंत्रित करते हैं।** YAML में घोषित करें कि "सत्यापित" के रूप में क्या गिना जाता है - एक सीमित, गैर-मूल्यांकन पूर्वानुमान डीएसएल (`field`/`op`/`value` + `all`/`any`/`not`/`implies`) - और इसे अपने रिपॉजिटरी में लागू करें। `dogfood-verify lint` के साथ शिप करने से पहले एक नीति को जांचें।
- **एक समानांतर-एजेंट स्वार्म प्रोटोकॉल।** कोडबेस के विरुद्ध बहु-एजेंट ऑडिट चलाएं, फिर कच्चे निष्कर्षों को पुन: प्रयोज्य पैटर्न और सिद्धांत में बदलें।
- **एक लाइव स्थिति सतह।** प्रति-रिपॉजिटरी रिकॉर्ड, इंडेक्स और एक स्थिति बैज, ये सभी एक ही साक्ष्य भंडार से परोसे जाते हैं।
- **एक पृष्ठ जो बताता है कि एक रिपॉजिटरी कैसे काम करता है।** एटलस एक रिपॉजिटरी के वर्कफ़्लो और मेनिफेस्ट को पढ़ता है, वे उपकरण जो यह चलाता है, इसकी आयात, लेखन और इतिहास, और `atlas/README.md` लिखता है: क्या आता है, क्या चलता है, यह कहां उतरता है, कौन इसे पढ़ता है, क्या क्या तोड़ता है, पिछली मानचित्र से क्या बदला है, कहां से शुरू करें। इसमें कोई भी वाक्य किसी व्यक्ति द्वारा नहीं लिखा गया है; `atlas check` सीआई विफल हो जाता है जब मानचित्र कोड से मेल खाना बंद कर देता है, `atlas explain` उत्तर देता है कि एक फ़ाइल, निर्देशिका या भाग सिस्टम में क्या है, `atlas mcp` एक एजेंट को सत्र के दौरान मानचित्र से समान प्रश्न पूछने देता है, और प्रत्येक पुल अनुरोध को संरचनात्मक डेल्टा एक टिप्पणी के रूप में मिलता है। `atlas check` यह भी बताता है, सूचना के रूप में, कि जब कोई नौकरी एक नोड संस्करण को पिन करती है जिसे वह उपकरण स्वीकार नहीं करता है जिसे यह चलाता है, या `npm ci` को एक लॉकफ़ाइल से चलाता है जिसमें नौकरी के प्लेटफ़ॉर्म के लिए कोई मूल बाइंडिंग नहीं है; और इसके अपस्ट्रीम के पीछे एक क्लोन को बताया जाता है कि कौन सा रेफ़ नए मानचित्र को रखता है।

यह [डॉगफूड लैब](https://github.com/dogfood-lab) संगठन का प्रमुख मोनोरेपो है - एक `swarm` सीएलआई और एक `atlas` सीएलआई के पीछे आठ `@dogfood-lab/*` पैकेज।

## त्वरित शुरुआत

```bash
npm install -g @dogfood-lab/dogfood-swarm
swarm --help
```

क्या आप चाहते हैं कि आपके अपने रिपॉजिटरी के परीक्षण साक्ष्य यहां रिकॉर्ड किए जाएं? **[`examples/` स्टार्टर किट](examples/)** आपको पांच मिनट में शुरू करने में मदद करता है (`dogfood-report` सबमिशन बनाता है; `dogfood-init` वर्कफ़्लो को स्केलेट करता है)। ऑपरेटर का गाइड, सीएलआई संदर्भ, स्कीमा संदर्भ और एकीकरण व्यंजनों को **[हैंडबुक](https://dogfood-lab.github.io/testing-os/handbook/)** में पाया जा सकता है। प्रति-संस्करण विवरण [CHANGELOG.md](CHANGELOG.md) में है।

## इसे एक निजी बेड़े के लिए चलाएं

सार्वजनिक साइट प्रत्येक सार्वजनिक रिपॉजिटरी को प्रस्तुत करती है जिसने एटलस को अपनाया है। उन रिपॉजिटरी के लिए जिन्हें आपके मशीन को नहीं छोड़ना चाहिए, समान इंजन एक कंटेनर के रूप में स्थायी मेमोरी के साथ भेजा जाता है:

```bash
mkdir -p atlas-data repos
cp docker/fleet.example.yml atlas-data/fleet.yml   # list your repositories, by mounted path or clone URL
docker compose -f docker/compose.example.yml up -d
```

`./atlas-data` स्मृति है: `fleet.yml`, प्रत्येक रेंडर, प्रत्येक रिपॉजिटरी का इतिहास और स्थिति। यह सेवा एक बार शुरू में स्मृति खाली होने पर मैपिंग करती है, फिर `fleet.yml` में निर्धारित समय पर, और `http://127.0.0.1:8080/` पर बेड़े की सूची, `/?repo=owner/name` पर प्रत्येक पृष्ठ और `/llms.txt` पर एजेंटों के लिए एक इंडेक्स प्रदान करती है। आपके द्वारा सूचीबद्ध रिपॉजिटरी के गिट फ़ेच को छोड़कर, कंटेनर से कुछ भी बाहर नहीं जाता; `./atlas-data` को हटाना ही एकमात्र तरीका है जिससे सब कुछ भुलाया जा सकता है। एक ही छवि एक रिपॉजिटरी पर सीएलआई चलाती है: `docker run --rm -v "$PWD:/repo" ghcr.io/dogfood-lab/atlas map`। कमांड चलाएं और फ़ाइल संरचना [`docker/README.md`](docker/README.md) में है।

## खतरा मॉडल

टेस्टिंग-ओएस `mcp-tool-shop-org/*` और `dogfood-lab/*` के तहत `repository_dispatch` के माध्यम से भेजे गए विश्वसनीय GitHub रिपॉजिटरी से डॉगफूड सबमिशन को संसाधित करता है। सत्यापनकर्ता को सीआई साक्ष्य की आवश्यकता होती है - दावा किए गए रन आईडी को प्रदाता के एपीआई के माध्यम से पुष्टि की जाती है, और गलत आकार, लापता संदर्भ या अमान्य नीति दावों वाले सबमिशन को अस्वीकार कर दिया जाता है।

**साक्ष्य ही पुष्टि है।** `github` सबमिशन के लिए, सत्यापनकर्ता पुष्टि करता है कि दावा किया गया GitHub एक्शन वास्तव में मौजूद है (GitHub एपीआई) और सबमिशन के `repo` और `commit_sha` को उस पुष्टि किए गए रन से जोड़ता है - एक लाइव, बिना कुंजी वाली जांच जो GitHub की अपनी ओआईडीसी पहचान में निहित है, इसलिए एक रिकॉर्ड किसी ऐसे रन या कमिट की पुष्टि नहीं कर सकता है जो नहीं हुआ। **GitLab सीआई** वैकल्पिक रूप से समर्थित है (`source.provider: gitlab`); एक GitLab सबमिशन एकमात्र मामला है जिसमें सत्यापनकर्ता एक गैर-गिटहब होस्ट को कॉल करता है (`gitlab.com/api`), और केवल `gitlab` सबमिशन के लिए।

**रिकॉर्ड अखंडता छेड़छाड़-रोधी है, छेड़छाड़-प्रूफ नहीं।** प्रत्येक बने रहने वाले रिकॉर्ड में एक `integrity` ब्लॉक होता है (`submission_digest` + `prev_digest`) जो एक केवल-जोड़ने योग्य हैश श्रृंखला बनाता है जिसे `node packages/ingest/run.js --verify-chain` पूरी तरह से ऑफ़लाइन में मान्य करता है - बैंड से बाहर छेड़छाड़, डिस्क भ्रष्टाचार और आंशिक पुनर्स्थापना का पता लगाता है। स्टब साक्ष्य, जो किसी एपीआई कॉल के बिना किसी भी दावे की पुष्टि करता है, केवल स्थानीय विकास के लिए मौजूद है: इसे सीआई में अस्वीकार कर दिया जाता है, और यह केवल एक स्पष्ट रूप से नामित `INGEST_REPO_ROOT` के तहत एक रिकॉर्ड लिखता है, इसलिए एक स्टब रिकॉर्ड इस रिपॉजिटरी की अपनी श्रृंखला में प्रवेश नहीं कर सकता है। श्रृंखला स्वयं अंतर्ग्रहण क्रेडेंशियल के खिलाफ बचाव नहीं करती है, जो एक रिकॉर्ड और श्रृंखला दोनों को फिर से लिख सकता है; इसे बंद करने के लिए लेखक के नियंत्रण के बाहर एक एंकर की आवश्यकता होती है। एक **वैकल्पिक, डिफ़ॉल्ट रूप से बंद एक्सआरपीएल एंकर** (`node packages/ingest/run.js --anchor-*`) श्रृंखला के शीर्ष को सार्वजनिक एक्सआरपी लेज़र पर गवाह बनाता है, जिससे एंकर किए गए बिंदु के नीचे किसी भी संक्षिप्तीकरण या पुनर्लेखन का पता लगाया जा सकता है - दूसरा प्रकटीकृत गैर-गिटहब कॉल, और केवल तभी जब कोई ऑपरेटर इसे सक्षम करता है।

**टेस्टिंग-ओएस क्या छूता है:** प्रत्येक `repository_dispatch` पेलोड में सबमिशन JSON; `policies/`, `fixtures/`, `records/`, `indexes/` और `dogfood/roadmap/` इस रिपॉजिटरी में (अंतिम केवल एक ऑपरेटर-ट्रिगर `swarm roadmap compile` द्वारा लिखा जाता है - कभी भी स्वचालित अंतर्ग्रहण पथ द्वारा नहीं); साक्ष्य सत्यापन के लिए `api.github.com` पर आउटबाउंड कॉल; और - केवल `github` सबमिशन के लिए - सबमिट किए गए रिपॉजिटरी के `dogfood/scenarios/<scenario_id>.yaml` का एक रीड-ओनली फ़ेच, जिस पर पुष्टि की गई है (आवश्यक-चरण प्रवर्तन को शक्ति प्रदान करने वाली परिदृश्य परिभाषा; उपयोग करने से पहले आकार-सीमित और स्कीमा-मान्य, जब `enforcement.mode: required` द्वारा आवश्यक होने पर विफल-बंद और अन्यथा दृश्यमान चेतावनी के साथ स्वीकार किया जाता है)।

**टेस्टिंग-ओएस क्या नहीं करता:** घोषित `dogfood/scenarios/` परिभाषा फ़ाइलों से परे उपभोक्ता स्रोत कोड, प्रेषण लिफ़ाफ़े से परे उपभोक्ता रिपॉजिटरी में गुप्त जानकारी, या इस रिपॉजिटरी के कार्यक्षेत्र के बाहर कुछ भी।

**खोज-अवस्था परिवर्तन प्रमाण-आधारित और केवल-जोड़ने वाले होते हैं।** स्वार्म नियंत्रण विमान के समापन क्रियाएँ (`swarm reopen`, `swarm close`) को एक स्पष्ट कारण, प्रमाण और - ऑपरेटर समापन के लिए - एक घोषित सत्यापन मोड की आवश्यकता होती है; प्रत्येक परिवर्तन एक अपरिवर्तनीय `finding_events` पंक्ति लिखता है जो कार्य करने वाले प्राधिकरण को रिकॉर्ड करता है। कोई स्वचालित पथ पुरानी होने पर किसी खोज को बंद नहीं कर सकता या भविष्यवाणी के आधार पर उसे फिर से नहीं खोल सकता, और कोई भी क्रिया घटना इतिहास को फिर से नहीं लिख सकती - गलत तरीके से उपयोग किए गए क्रेडेंशियल परिवर्तन जोड़ सकते हैं, लेकिन प्रत्येक जोड़ स्वयं रिकॉर्ड पर होता है।

**नेटवर्क सतह।** डिफ़ॉल्ट रूप से एकमात्र आउटगोइंग `api.github.com` है (केवल-पढ़ने के लिए: उत्पत्ति की पुष्टि + ऊपर दी गई परिदृश्य-परिभाषा प्राप्त करना)। दोनों अपवाद वैकल्पिक हैं और ऊपर बताए गए हैं: एक GitLab-प्रदाता सबमिशन (`gitlab.com/api`), और एक ऑपरेटर-सक्षम XRPL एंकर रन। **कोई टेलीमेट्री नहीं, कोई एनालिटिक्स नहीं - यह कोडबेस कभी भी घर नहीं भेजता; उन दो वैकल्पिक पथों के अभाव में, यह GitHub से परे कोई नेटवर्क सतह उजागर नहीं करता है।** रिसीवर वर्कफ़्लो `contents: write` के साथ चलता है जो केवल इस रिपॉजिटरी तक सीमित है।

## पैकेज

| पैकेज | स्रोत | उद्देश्य |
|---------|--------|---------|
| `@dogfood-lab/schemas` | TypeScript | 8 JSON स्कीमा (रिकॉर्ड, खोज, पैटर्न, अनुशंसा, सिद्धांत, नीति, परिदृश्य, सबमिशन)। |
| `@dogfood-lab/verify` | JS | केंद्रीय सबमिशन सत्यापनकर्ता। सबमिशन यहां से गुजरते हैं इससे पहले कि उन्हें स्थायी रूप से संग्रहीत किया जाए। |
| `@dogfood-lab/findings` | JS | खोज अनुबंध + प्राप्त करें/समीक्षा करें/संश्लेषण करें/सलाह दें पाइपलाइन। |
| `@dogfood-lab/ingest` | JS | पाइपलाइन ग्लू: प्रेषण → सत्यापित करें → स्थायी करें → अनुक्रमित करें। |
| `@dogfood-lab/report` | JS | स्रोत रिपॉजिटरी के लिए सबमिशन बिल्डर। |
| `@dogfood-lab/portfolio` | JS | क्रॉस-रिपॉजिटरी पोर्टफोलियो जनरेटर। |
| `@dogfood-lab/dogfood-swarm` | JS | 10-चरण समानांतर-एजेंट प्रोटोकॉल + SQLite नियंत्रण विमान + `swarm` बिन। |
| `@dogfood-lab/atlas` | JS | एक रिपॉजिटरी पढ़ता है और उस पृष्ठ को लिखता है जिसमें बताया गया है कि यह कैसे काम करता है (`atlas/README.md`); `atlas check` CI में मानचित्र को नियंत्रित करता है, और `atlas mcp` इससे एजेंटों को उत्तर देता है। कोई भी संबंधित निर्भरता नहीं; किसी भी रिपॉजिटरी में चलता है। |

भाई परीक्षण उपकरण जो **स्वतंत्र रहते हैं** लेकिन प्रकाशित एपीआई के माध्यम से एकीकृत होते हैं: [`shipcheck`](https://github.com/mcp-tool-shop-org/shipcheck), [`repo-knowledge`](https://github.com/mcp-tool-shop-org/repo-knowledge), [`ai-eyes-mcp`](https://github.com/mcp-tool-shop-org/ai-eyes-mcp), [`taste-engine`](https://github.com/mcp-tool-shop-org/taste-engine), [`style-dataset-lab`](https://github.com/mcp-tool-shop-org/style-dataset-lab)।

## लेआउट

```
testing-os/
├── packages/                  # 8 workspace packages (@dogfood-lab/*)
├── atlas/                     # This repository's own Atlas page and map, written by `atlas map`
├── site/                      # Astro Starlight handbook → dogfood-lab.github.io/testing-os/handbook/
├── swarms/                    # Swarm-run artifacts + control-plane.db
├── indexes/                   # Generated read API: latest-by-repo.json, failing.json, stale.json, trends.json, badges/ (shields.io endpoints)
├── policies/                  # Policy YAML by repo
├── records/                   # Submission landing pad (ingest.yml writes here)
├── fixtures/                  # Test/example fixtures
├── docs/                      # Contract docs + architecture notes
├── examples/                  # Copy-paste consumer starter kit (dogfood.yml + scenario + policy)
├── scripts/                   # Repo-level utilities (sync-version, build)
└── .github/workflows/         # ci.yml, ingest.yml, pages.yml, release.yml, self-dogfood.yml, atlas-render.yml, scorecard.yml
```

## स्थानीय विकास

```bash
git clone https://github.com/dogfood-lab/testing-os.git
cd testing-os
npm install
npm run build       # tsc --build across all packages
npm test            # vitest for schemas, node --test for the rest
npm run verify      # version-sync + doc-drift + regression-pin gates + build + tests (canonical pre-commit check — NOT the same as build && test)
```

नोड ≥ 22 की आवश्यकता है। CI मैट्रिक्स `ubuntu-latest` पर नोड 22 + 24 चलाता है; स्थानीय रूप से नोड 25 पर मान्य।

**समर्थित फ़ाइल सिस्टम:** APFS, HFS+, ext4 (CI आधार रेखा), NTFS - कोई भी जो POSIX `link(2)` को लागू करता है। **समर्थित नहीं:** exFAT, FAT32। [`packages/findings/lib/file-lock.js`](packages/findings/lib/file-lock.js) में फ़ाइल-लॉक CAS को परमाणु प्रकाशन के लिए हार्डलिंक सिमेंटिक्स की आवश्यकता होती है; exFAT पर, `linkSync` `ENOTSUP` फेंकता है (जोरदार, मौन नहीं)। सामान्य समस्या: क्रॉस-प्लेटफ़ॉर्म बाहरी एसएसडी अक्सर exFAT के रूप में स्वरूपित होते हैं - इसके बजाय रिपॉ को स्थानीय APFS/HFS+ पर क्लोन करें। पूर्ण सत्र G सत्यापन मैट्रिक्स के लिए [`docs/m5-validation-2026-04-29.md`](docs/m5-validation-2026-04-29.md) देखें।

## संस्करण

सभी `@dogfood-lab/*` पैकेज एक साथ अपडेट होते हैं - मोनोरेपो में एक संख्या। सात पैकेज `@dogfood-lab` के तहत v1.29.0 पर लॉकस्टेप में npm पर प्रकाशित होते हैं (`schemas`, `verify`, `report`, `ingest`, `findings`, `dogfood-swarm`, `atlas`); आठवां, `@dogfood-lab/portfolio`, आंतरिक रहता है। इस रीडमी के शीर्ष के पास संस्करण पंक्ति को प्रत्येक `npm run build` पर [`scripts/sync-version.mjs`](scripts/sync-version.mjs) के माध्यम से `package.json` से स्वचालित रूप से जोड़ा जाता है (स्थानीयकृत `README.*.md` विविधताओं सहित)।

## लाइसेंस

[MIT](LICENSE) © 2026 mcp-tool-shop

---

<div align="center">

**[हैंडबुक](https://dogfood-lab.github.io/testing-os/handbook/)** · **[सभी रिपॉजिटरी](https://github.com/orgs/dogfood-lab/repositories)** · **[प्रोफ़ाइल](https://github.com/dogfood-lab)**

*पहले खाओ। बाद में शिप करो।*

</div>
