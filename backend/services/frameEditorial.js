'use strict';
const {createHash}=require('node:crypto');
// Reviewed live cover photos and legacy copy, 28 Dec 2026. No dimensions, stock, or additional components inferred.
const entries=Object.freeze({
  "bmw-m4-3d-car-frame-design-1": {
    "name": "BMW M4 3D Car Frame – Design 1",
    "cover": "https://cdn.snera.in/images/snera_import_fea6b8e313bd9993258edd4406be4568.webp",
    "hash": "bc48df3540782664484123ad9e3e440963ff5a2d210a14d7e9c0943995490fe4",
    "oldAlt": "BMW M4 3D Car Frame – Design 1",
    "oldMeta": "BMW M4 3D Car Frame – Design 1. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 3D Car Frame – Design 1. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Black M4 with pale tyre-smoke graphics on a grey backing in a black display frame",
    "summary": "BMW M4 3D Car Frame – Design 1. Black m4 with pale tyre-smoke graphics on a grey backing.",
    "copy": "Choose the dark BMW M4 diecast model above the grey automotive graphic, with pale smoke marks around its outline and a black frame border. The restrained palette works if you want the car silhouette to stand out without a bright accent colour.",
    "q": "How is Design 1 different from the red BMW frame?",
    "a": "Design 1 has a predominantly grey backing and dark car; Design 4 pairs its dark model with red artwork. Compare the full frame photos before deciding."
  },
  "bmw-m4-3d-car-frame-design-2": {
    "name": "BMW M4 3D Car Frame – Design 2",
    "cover": "https://cdn.snera.in/images/snera_import_15ab36eee99114643dcc7050ee2a7b95.webp",
    "hash": "30dd110f03c3f42ed1fcc5eb199e81fce746c81c3e59af14425293a71593934c",
    "oldAlt": "BMW M4 3D Car Frame – Design 2",
    "oldMeta": "BMW M4 3D Car Frame – Design 2. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 3D Car Frame – Design 2. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "White M4 and two tall dark racing stripes in a black display frame",
    "summary": "BMW M4 3D Car Frame – Design 2. White m4 and two tall dark racing stripes.",
    "copy": "A white BMW M4 diecast miniature sits on a light backing with two dark vertical stripes and a prominent BMW M4 caption. Its white body contrasts against the black border and the darker roof area.",
    "q": "Which BMW M4 frame has a white car?",
    "a": "Design 2 shows a white M4 in the main product photo. Choose it if the recipient's favourite car is white, rather than selecting a darker M4 based only on its model name."
  },
  "bmw-m4-3d-car-frame-design-3": {
    "name": "BMW M4 3D Car Frame – Design 3",
    "cover": "https://cdn.snera.in/images/snera_import_207b4d13060cd916fcd8f0917707c1b8.webp",
    "hash": "d56201ef16f2a3edbd1a20681fb309919f98ae5518c60aef0b8e0690b45701c4",
    "oldAlt": "BMW M4 3D Car Frame – Design 3",
    "oldMeta": "BMW M4 3D Car Frame – Design 3. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 3D Car Frame – Design 3. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Dark M4 next to red and blue motorsport stripes in a black display frame",
    "summary": "BMW M4 3D Car Frame – Design 3. Dark m4 next to red and blue motorsport stripes.",
    "copy": "Design 3 sets the dark BMW M4 diecast model beside angled red and blue racing-style lines on a dark background. Choose this version for a motorsport-inspired display rather than the large centred lettering of Design 2.",
    "q": "Where are the racing stripes on Design 3?",
    "a": "They are part of the artwork beside the model, not a claim about the paint on the miniature. Look at the full frame image to compare the diagonal layout."
  },
  "bmw-m4-3d-car-frame-design-4": {
    "name": "BMW M4 3D Car Frame – Design 4",
    "cover": "https://cdn.snera.in/images/snera_import_0e2c83fb94dad5564bba16e966d9b631.webp",
    "hash": "79896c54f53bcf5f558fd7dbab301761630f970f27298c34d5bda65a5f806c69",
    "oldAlt": "BMW M4 3D Car Frame – Design 4",
    "oldMeta": "BMW M4 3D Car Frame – Design 4. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 3D Car Frame – Design 4. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Dark M4 on a bright red racing backdrop in a black display frame",
    "summary": "BMW M4 3D Car Frame – Design 4. Dark m4 on a bright red racing backdrop.",
    "copy": "The black BMW M4 miniature is set against a vivid red graphic with dark central lines and a bold BMW M4 caption near the bottom. The diecast car's dark shape creates a noticeable contrast with the red area.",
    "q": "What is the difference between M4 Designs 4 and 6?",
    "a": "Design 4 shows a brighter red graphic and the car with its doors open in the cover photo, whereas Design 6 has a more muted red backdrop and an overhead closed-door view."
  },
  "bmw-m4-3d-car-frame-design-5": {
    "name": "BMW M4 3D Car Frame – Design 5",
    "cover": "https://cdn.snera.in/images/snera_import_47d2d0687a9e4e4d3ad6431ab96b9711.webp",
    "hash": "f0f4019d0e3f5160df412be41881195b6fbbf9fa2f83827839170ad1c6a0edab",
    "oldAlt": "BMW M4 3D Car Frame – Design 5",
    "oldMeta": "BMW M4 3D Car Frame – Design 5. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 3D Car Frame – Design 5. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Dark M4 centred on a pale grey backing in a black display frame",
    "summary": "BMW M4 3D Car Frame – Design 5. Dark m4 centred on a pale grey backing.",
    "copy": "This framed BMW M4 diecast model uses a light grey upper background that darkens near the lower caption. The cover photo shows the car from directly above, with its door outlines visible against the lighter graphic.",
    "q": "Does Design 5 have a red background?",
    "a": "No; the main photo has a pale-to-dark grey background. If you prefer a large red colour accent, compare Design 4 and Design 6."
  },
  "bmw-m4-3d-car-frame-design-6": {
    "name": "BMW M4 3D Car Frame – Design 6",
    "cover": "https://cdn.snera.in/images/snera_import_d929d73518b1d5ab535cf3f5c1d9270f.webp",
    "hash": "cfdceb25ac1291ad2f3a8c8d191572b2d68715bc4d8f9a40af9a2b93f681c185",
    "oldAlt": "BMW M4 3D Car Frame – Design 6",
    "oldMeta": "BMW M4 3D Car Frame – Design 6. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 3D Car Frame – Design 6. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Black M4 viewed from above on a muted red backdrop in a black display frame",
    "summary": "BMW M4 3D Car Frame – Design 6. Black m4 viewed from above on a muted red backdrop.",
    "copy": "Design 6 features a dark BMW M4 model viewed from above on muted red artwork, with thin vertical lines and white model lettering at the bottom. Choose it for a quieter red accent than Design 4.",
    "q": "How do I compare the two red M4 frames?",
    "a": "Check the car pose and background shade in each cover: Design 6 shows a closed-door overhead view on muted red. Design 4 has brighter red artwork."
  },
  "bmw-m4-3d-car-frame-design-7": {
    "name": "BMW M4 3D Car Frame – Design 7",
    "cover": "https://cdn.snera.in/images/snera_import_d1548146d2c7f4bd0d254e1a9de91dd0.webp",
    "hash": "a006728c7ea7553a902eebcdc8c590ebfd9a253dcc359ad11fdc2a7e9444afbf",
    "oldAlt": "BMW M4 3D Car Frame – Design 7",
    "oldMeta": "BMW M4 3D Car Frame – Design 7. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 3D Car Frame – Design 7. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Dark BMW miniature over a grey road-style graphic in a black display frame",
    "summary": "BMW M4 3D Car Frame – Design 7. Dark bmw miniature over a grey road-style graphic.",
    "copy": "The Design 7 BMW M4 display has a dark diecast car on a grey graphic with a central line and small red accents. The open-door pose in the cover photo makes the outline wider than the narrow overhead pose in Design 6.",
    "q": "What should I look at when comparing M4 Design 7?",
    "a": "Look at the road-like backing, white BMW lettering and the car angle. Choose the design by its actual artwork rather than relying on the numbered name."
  },
  "bmw-m4-3d-car-frame-design-8": {
    "name": "BMW M4 3D Car Frame – Design 8",
    "cover": "https://cdn.snera.in/images/snera_import_0239f89b32779eff1f57397fe69b8af3.webp",
    "hash": "3ccae6d3217c003b5ba0d639998a787f4ea0a7f7367dca45f00f3710dbe9b6f8",
    "oldAlt": "BMW M4 3D Car Frame – Design 8",
    "oldMeta": "BMW M4 3D Car Frame – Design 8. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 3D Car Frame – Design 8. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Yellow BMW M4 on grey backing with twin stripes in a black display frame",
    "summary": "BMW M4 3D Car Frame – Design 8. Yellow bmw m4 on grey backing with twin stripes.",
    "copy": "A bright yellow BMW M4 diecast model stands out on a grey, vertically striped background. The yellow body is the main colour accent, with white BMW M4 lettering below it.",
    "q": "Is Design 8 the same as São Paulo Yellow Design 1?",
    "a": "Both show a yellow M4, but the backings differ: Design 8 shows vertical stripes and Design 1 of São Paulo Yellow uses a lime-coloured graphic and a smoke motif."
  },
  "bmw-m4-sao-paulo-yellow-3d-car-frame-design-1": {
    "name": "BMW M4 São Paulo Yellow 3D Car Frame – Design 1",
    "cover": "https://cdn.snera.in/images/snera_import_0b32b2b96ab8b7237c8b278162ca0228.webp",
    "hash": "1e293f5a7e6f307f9133076100f7e5f081cee273fafea00bf1e4a6f4ba1904de",
    "oldAlt": "BMW M4 São Paulo Yellow 3D Car Frame – Design 1",
    "oldMeta": "BMW M4 São Paulo Yellow 3D Car D1. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 São Paulo Yellow 3D Car D1. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Yellow M4 with lime and dark smoke-style artwork in a black display frame",
    "summary": "BMW M4 São Paulo Yellow 3D Car Frame – Design 1. Yellow m4 with lime and dark smoke-style artwork.",
    "copy": "This São Paulo Yellow BMW M4 frame combines a yellow diecast miniature with a lime-green and dark graphic, bold side lettering and pale smoke-style artwork near the rear. The contrast makes the car the dominant visual detail.",
    "q": "What distinguishes São Paulo Yellow Design 1?",
    "a": "Its bright lime-and-dark graphic includes a smoke motif and large side lettering; the second yellow design uses a white backing with a printed car illustration."
  },
  "bmw-m4-sao-paulo-yellow-3d-car-frame-design-2": {
    "name": "BMW M4 São Paulo Yellow 3D Car Frame – Design 2",
    "cover": "https://cdn.snera.in/images/snera_import_3d89db01f28de9bb5a35c9ffe1ad4058.webp",
    "hash": "eb973c34d9eeda2aeb8e93f01237c51ed7bb992ba2f40a00cd7dea31274ed8c2",
    "oldAlt": "BMW M4 São Paulo Yellow 3D Car Frame – Design 2",
    "oldMeta": "BMW M4 São Paulo Yellow 3D Car D2. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M4 São Paulo Yellow 3D Car D2. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Yellow M4 over a matching printed illustration on white in a black display frame",
    "summary": "BMW M4 São Paulo Yellow 3D Car Frame – Design 2. Yellow m4 over a matching printed illustration on white.",
    "copy": "The second São Paulo Yellow design places a yellow M4 diecast model over a white backing that includes a yellow car illustration. The miniature and printed image give two different views of the same model.",
    "q": "Is the yellow car illustration the same as another miniature?",
    "a": "The main photo shows a raised yellow model and a printed yellow car image behind it; the illustration is part of the backing, not an additional model."
  },
  "bmw-m8-3d-car-frame": {
    "name": "BMW M8 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_82bf9b73186e90e8509b644db29378e8.webp",
    "hash": "9bb5e68c0ac1385edd371119ae7aaf80272bdba9a67ef8c5a2edde40331a83a2",
    "oldAlt": "BMW M8 3D Car Frame",
    "oldMeta": "BMW M8 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "BMW M8 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Black BMW M8 against textured dark artwork in a black display frame",
    "revision": "2027-01-01T07:00:00Z",
    "summary": "BMW M8 3D Car Frame for Display. A black BMW M8 sits against dark textured artwork. Check the frame size before choosing a wall.",
    "copy": "The BMW M8 diecast car is positioned diagonally over a textured dark graphic with BMW lettering. It is a different model from the M4 designs, so check the front shape and proportions when selecting a gift for a BMW enthusiast.",
    "q": "Does the separate car in the photo mean two models are included?",
    "a": "The listing is for the BMW M8 3D car frame. The cover photo also shows a separate loose car beside it; confirm the contents with SNERA rather than assuming an extra miniature is included."
  },
  "defender-3d-car-frame": {
    "name": "Defender 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_dcb22bf474fc1cc61ff58a54e85d9134.webp",
    "hash": "9d0e02d247765c87b1f83e50955e91eef466ea46d5563a8ac28e1e0c11495f55",
    "oldAlt": "Defender 3D Car Frame",
    "oldMeta": "Defender 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Defender 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Defender 110 miniature with a pale typographic backdrop in a black display frame",
    "revision": "2027-01-01T07:00:00Z",
    "summary": "Defender 3D Car Frame for Display. The Defender 110 miniature stands out against a pale backdrop with bold lettering.",
    "copy": "The Defender frame shows a diecast SUV from above, set against pale and grey artwork with large Defender lettering and a smaller Defender 110 caption. Its angular roof and upright shape are the focus of the composition.",
    "q": "Which Defender is shown in this frame?",
    "a": "The main artwork reads Defender 110. Compare the vehicle and lettering in the photos with the recipient's preferred model before choosing the Tasman Blue version."
  },
  "defender-tasman-blue-3d-car-frame": {
    "name": "Defender Tasman Blue 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_ec1323d5f18b8d27a54a6ae3a27901d6.webp",
    "hash": "f13586f9a3654f035ca796080cff3021a0adae77d7cf39aec747341cf082e608",
    "oldAlt": "Defender Tasman Blue 3D Car Frame",
    "oldMeta": "Defender Tasman Blue 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Defender Tasman Blue 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Dark Tasman Blue Defender over blue-grey artwork in a black display frame",
    "summary": "Defender Tasman Blue 3D Car Frame. Dark tasman blue defender over blue-grey artwork.",
    "copy": "The Tasman Blue Defender frame uses a darker vehicle and muted blue-grey backing, with the model set at a diagonal. The Defender lettering beneath it keeps the composition simple.",
    "q": "How does the Tasman Blue version differ from the other Defender?",
    "a": "The Tasman Blue cover has darker, blue-grey artwork and an angled SUV. The other Defender has a lighter backing with a large Defender 110 caption."
  },
  "ferrari-la-ferrari-3d-car-frame": {
    "name": "Ferrari LA Ferrari 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_89d43bb1a0aff273062d9b5e5b40e2af.webp",
    "hash": "0030798569bb089b9afe5157d261c8dead773de92dc96898488bc18675e43ff9",
    "oldAlt": "Ferrari LA Ferrari 3D Car Frame",
    "oldMeta": "Ferrari LA Ferrari 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Ferrari LA Ferrari 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Dark LaFerrari over grey artwork with yellow lines in a black display frame",
    "title": "Ferrari LaFerrari 3D Frame with Diecast Car",
    "summary": "Ferrari LaFerrari 3D Frame with Diecast Car. A dark model car sits over grey artwork with yellow accents in a black display frame.",
    "copy": "The Ferrari LaFerrari frame shows a dark diecast supercar from above against grey artwork, accented by yellow lines and a small emblem near the lower edge. The narrow central silhouette emphasises the roof and rear section.",
    "q": "What is the main colour accent on this LaFerrari frame?",
    "a": "The main photo shows a dark model and yellow graphic lines below it. Compare this with the red Ferrari 488 frame if you want a red car rather than a dark model."
  },
  "fortuner-3d-car-frame-design-1": {
    "name": "Fortuner 3D Car Frame – Design 1",
    "cover": "https://cdn.snera.in/images/snera_import_097906d89a55b036d7ecea7c2846a5b1.webp",
    "hash": "3afe9f9edf372edab15acc9fbc547dec979f540bf304a210a64b6acdc128f931",
    "oldAlt": "Fortuner 3D Car Frame – Design 1",
    "oldMeta": "Fortuner 3D Car Frame – Design 1. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Fortuner 3D Car Frame – Design 1. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "White Fortuner on a diagonal blue-grey graphic in a black display frame",
    "summary": "Fortuner 3D Car Frame – Design 1. White fortuner on a diagonal blue-grey graphic.",
    "copy": "The Fortuner Design 1 frame shows a white diecast SUV on a diagonal blue-grey photographic graphic with Fortuner lettering. Its light model contrasts with the darker parts of the backing and black frame border.",
    "q": "Which Fortuner design shows a white SUV?",
    "a": "Design 1 shows a white SUV angled across blue-grey artwork. Design 2 of the standard Fortuner shows a dark vehicle from overhead."
  },
  "fortuner-3d-car-frame-design-2": {
    "name": "Fortuner 3D Car Frame – Design 2",
    "cover": "https://cdn.snera.in/images/snera_import_172297d2cd9140e00f9ff029ad92d88f.webp",
    "hash": "8ea6cead8ea86d456318541cc3801872054221892fa3f510c6ee13f15f3b03c1",
    "oldAlt": "Fortuner 3D Car Frame – Design 2",
    "oldMeta": "Fortuner 3D Car Frame – Design 2. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Fortuner 3D Car Frame – Design 2. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Dark Fortuner on grey wave-style artwork in a black display frame",
    "summary": "Fortuner 3D Car Frame – Design 2. Dark fortuner on grey wave-style artwork.",
    "copy": "The second Fortuner design centres a dark diecast SUV vertically above white wave-like artwork and a neutral grey background. Its symmetrical overhead layout is noticeably different from the angled white SUV in Design 1.",
    "q": "How do I compare Fortuner Design 2 with the black Fortuner designs?",
    "a": "Design 2 has a pale grey and white wave-style backing; the two named black Fortuner editions use darker blue artwork. Compare the caption layout in their cover photos."
  },
  "fortuner-black-3d-car-frame-design-1": {
    "name": "Fortuner Black 3D Car Frame – Design 1",
    "cover": "https://cdn.snera.in/images/snera_import_029614924cbedba59473997d60474187.webp",
    "hash": "0d00559f7b7f94aa09b5a2379b58502e1e429ad51afea4d35a22ae31dcbe5ca0",
    "oldAlt": "Fortuner Black 3D Car Frame – Design 1",
    "oldMeta": "Fortuner Black 3D Car Frame – Design 1. Automotive wall decor for car enthusiasts. Shop online in India.",
    "oldOg": "Fortuner Black 3D Car Frame – Design 1. Automotive wall decor for car enthusiasts. Shop online in India.",
    "alt": "Black Fortuner on blue graphic with prominent text in a black display frame",
    "revision": "2027-01-01T07:00:00Z",
    "summary": "Fortuner Black 3D Car Frame – Design 1. A black SUV sits over bold lettering on blue artwork. Compare the quieter caption on Design 2.",
    "copy": "Black Fortuner Design 1 uses a diagonally placed diecast SUV against deep blue artwork with a large upper caption and an additional lower text area. It suits a collector who prefers the denser poster-style layout.",
    "q": "What is the difference between Black Fortuner Designs 1 and 2?",
    "a": "Design 1 has a larger upper caption and extra text below the car; Design 2 has a simpler blue composition with Fortuner lettering near the bottom."
  },
  "fortuner-black-3d-car-frame-design-2": {
    "name": "Fortuner Black 3D Car Frame – Design 2",
    "cover": "https://cdn.snera.in/images/snera_import_487100b6e81fdbfa85e158592a4b03e5.webp",
    "hash": "f1de005c339711da4ac4f24930258062ae695fdcce10f629ed91debb9779fbc1",
    "oldAlt": "Fortuner Black 3D Car Frame – Design 2",
    "oldMeta": "Fortuner Black 3D Car Frame – Design 2. Automotive wall decor for car enthusiasts. Shop online in India.",
    "oldOg": "Fortuner Black 3D Car Frame – Design 2. Automotive wall decor for car enthusiasts. Shop online in India.",
    "alt": "Black Fortuner on a blue background with a small lower caption in a black display frame",
    "revision": "2027-01-01T07:00:00Z",
    "summary": "Fortuner Black 3D Car Frame – Design 2. The small caption below the black SUV leaves more of the blue background visible than in Design 1.",
    "copy": "Black Fortuner Design 2 positions the dark diecast SUV on blue artwork, keeping the lower Fortuner caption as the main text. It offers a less text-heavy composition than Black Fortuner Design 1.",
    "q": "Which black Fortuner frame has the simpler caption?",
    "a": "Design 2 shows a smaller caption near the lower part of the cover. Design 1 adds a larger top heading and more lower text; the model is black in both photos."
  },
  "g-wagon-3d-car-frame": {
    "name": "G Wagon 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_f6129ad35fad986c49976ebd6bcb59c6.webp",
    "hash": "5e9b7954807a894ad18be9884796d1137e33b2252e549b6e66d6cd40bdef6d22",
    "oldAlt": "G Wagon 3D Car Frame",
    "oldMeta": "G Wagon 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "G Wagon 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Black G Wagon with grey water-style artwork in a black display frame",
    "revision": "2027-01-01T07:00:00Z",
    "summary": "G Wagon 3D Car Frame for Display. A black G Wagon miniature sits over a grey ripple pattern. See the model and artwork up close.",
    "copy": "This G Wagon frame features a black diecast SUV, an angular roofline and a grey image with a pale splash graphic. The G-Class wording in the cover helps identify the vehicle in a collection of SUV frames.",
    "q": "What does the G Wagon frame depict?",
    "a": "The product photo shows a dark G-Class-style SUV on grey artwork, rather than one of the Fortuner or Defender models. Check the photo against the vehicle the recipient likes."
  },
  "lamborghini-aventador-3d-car-frame": {
    "name": "Lamborghini Aventador 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_e7a7e35c09423e2b9ed23d1497ef19d0.webp",
    "hash": "3ced507d9f0e59b1fb9d908324bb2c4ba6098401cbfb9abd3b893603b4ccbda5",
    "oldAlt": "Lamborghini Aventador 3D Car Frame",
    "oldMeta": "Lamborghini Aventador 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India.",
    "oldOg": "Lamborghini Aventador 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India.",
    "alt": "Dark Aventador centred on grey artwork in a black display frame",
    "summary": "Lamborghini Aventador 3D Car Frame. Dark aventador centred on grey artwork.",
    "copy": "The Lamborghini Aventador frame uses an overhead dark diecast supercar against a mostly grey background, with the emblem placed beneath the pointed car silhouette. Its relatively minimal layout puts attention on the car shape.",
    "q": "How does this Aventador differ from the yellow Aventador SVJ frame?",
    "a": "This listing's photo shows a dark model and grey backing. The separate Aventador SVJ listing has yellow artwork and a different model designation; compare them by photo and name."
  },
  "mustang-gt-3d-car-frame": {
    "name": "Mustang GT 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_d38cd15d9df994b3684efe363636ac83.webp",
    "hash": "e05d3565bd6ffbd30b306c5686d8fcd1f11097be574caa40311b1db8d3bd2db1",
    "oldAlt": "Mustang GT 3D Car Frame",
    "oldMeta": "Mustang GT 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Mustang GT 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Blue Mustang GT with white racing stripes on grey artwork in a black display frame",
    "summary": "Mustang GT 3D Car Frame. Blue mustang gt with white racing stripes on grey artwork.",
    "copy": "The Mustang GT frame places a bright blue diecast car along contrasting pale stripes on grey backing, with a horse emblem beneath it. The roof and stripe layout are the strongest visual details of this display.",
    "q": "Which Mustang frame shows blue racing stripes?",
    "a": "The pictured car is blue with pale twin stripes, and blue accents continue on the background. Compare the product images if you are matching a specific paint colour."
  },
  "rolls-royce-phantom-3d-car-frame": {
    "name": "Rolls Royce Phantom 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_7fb7fbc07cc688b8e8caa8484cb8063d.webp",
    "hash": "f8ae996a9bcebd60e2c53f9a265dd8ba3b27ae0e56d94b795e1ef27de75c6459",
    "oldAlt": "Rolls Royce Phantom 3D Car Frame",
    "oldMeta": "Rolls Royce Phantom 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Rolls Royce Phantom 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Dark Phantom with a cream roof and warm red graphic accents in a black display frame",
    "summary": "Rolls Royce Phantom 3D Car Frame. Dark phantom with a cream roof and warm red graphic accents.",
    "copy": "The Rolls Royce Phantom frame showcases a long diecast sedan in an overhead pose, with a light roof contrasting against the darker body. Warm red accents appear on its otherwise neutral backing.",
    "q": "What makes the Phantom frame visually different from a sports-car frame?",
    "a": "The main photo has a longer sedan silhouette, a light roof and a dark body. Check these details in the image rather than choosing only by frame colour."
  },
  "scorpio-black-3d-car-frame": {
    "name": "Scorpio Black 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_b460faba10b019965c57f9c362e5a0fe.webp",
    "hash": "630c03a4f489292e3ced3c938a5140fdddcc2611b03398f4d8ac56ae92598a62",
    "oldAlt": "Scorpio Black 3D Car Frame",
    "oldMeta": "Scorpio Black 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Scorpio Black 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Black Scorpio over a deep blue graphic with Scorpio lettering in a black display frame",
    "summary": "Scorpio Black 3D Car Frame. Black scorpio over a deep blue graphic with scorpio lettering.",
    "copy": "A black Scorpio diecast SUV appears diagonally across deep blue artwork with a bright Scorpio caption. The vehicle silhouette and large model name make this version distinct from the Scorpio N display.",
    "q": "Is the Black Scorpio frame the same as Scorpio N?",
    "a": "No; the main caption reads Scorpio, while the Scorpio N frame has Scorpio N lettering and a grey-blue backing. Select the vehicle the recipient actually prefers."
  },
  "scorpio-n-black-3d-car-frame": {
    "name": "Scorpio N Black 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_c7784f273b16b6793092a59fef58a666.webp",
    "hash": "9df816fafc570e34deaf0a71674aa2370537f80947dce9b3fe4cbf8eeca67519",
    "oldAlt": "Scorpio N Black 3D Car Frame",
    "oldMeta": "Scorpio N Black 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Scorpio N Black 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Black Scorpio N on grey-blue artwork with Scorpio N caption in a black display frame",
    "summary": "Scorpio N Black 3D Car Frame. Black scorpio n on grey-blue artwork with scorpio n caption.",
    "copy": "The Scorpio N frame shows a dark diecast SUV angled across grey-blue artwork with a prominent Scorpio N caption. It is distinct from the standard Scorpio design that uses deeper blue backing.",
    "q": "Which frame is intended for a Scorpio N owner?",
    "a": "This product's cover reads Scorpio N. Compare its body shape and lettering with the standard Scorpio frame before buying a model-specific gift."
  },
  "thar-black-3d-car-frame": {
    "name": "Thar Black 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_488b66078ed3f97a16c4af7d1911da37.webp",
    "hash": "4c509c36a4691783056411a46ff770cbcfcea44757ac0dd4c1d86465c614632c",
    "oldAlt": "Thar Black 3D Car Frame",
    "oldMeta": "Thar Black 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Thar Black 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Black Thar angled across grey road-style artwork in a black display frame",
    "summary": "Thar Black 3D Car Frame. Black thar angled across grey road-style artwork.",
    "copy": "The Thar Black frame has a dark diecast SUV set at an angle over grey artwork with road lines, pale cloud effects and Mahindra Thar lettering. The black model is the subtle option alongside the bright red Thar.",
    "q": "How do I choose between black and red Thar frames?",
    "a": "Both main photos show Thar lettering and road-style artwork. Choose Black for a dark vehicle, or Red for a vivid body colour. Confirm the frame dimensions and display fittings before ordering if they matter."
  },
  "thar-red-3d-car-frame": {
    "name": "Thar Red 3D Car Frame",
    "cover": "https://cdn.snera.in/images/snera_import_dfea5c68c39aa157105c37d20f9f221f.webp",
    "hash": "f1e07331c4cfa1f6e9a2683a3b03805af876a80bfe6da89f10c449735368f4d5",
    "oldAlt": "Thar Red 3D Car Frame",
    "oldMeta": "Thar Red 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "oldOg": "Thar Red 3D Car Frame. Automotive wall decor for car enthusiasts. Shop online in India. See the product photos and available choices at SNERA.",
    "alt": "Red Thar with a dark roof on grey road-style artwork in a black display frame",
    "revision": "2027-01-01T07:00:00Z",
    "summary": "Red Thar 3D Car Frame for Display. The bright red body and dark roof stand out against grey road artwork. Compare it with the black Thar.",
    "copy": "The Thar Red frame puts a bright red diecast off-roader over grey artwork with road lines and a Mahindra Thar caption. The cover photo shows the car at an angle, with a dark roof and red doors visible.",
    "q": "What distinguishes the red Thar frame from the black one?",
    "a": "The red body stands out against the grey backing. The black version uses a dark body on a similar road-style composition; compare the vehicle colour and pose in the photos."
  }
});

function frameEditorial(product, seo) {
  const row=entries[product.slug];
  if (!row || product.isActive===false || product.category!=='3D Car Frames' || product.name!==row.name ||
    product.images?.[0]!==row.cover || product.designMode || product.colorGroups?.length ||
    !Array.isArray(product.sizes) || product.sizes.length!==1 || product.sizes[0]!=='Standard' ||
    createHash('sha256').update(String(product.description||'')).digest('hex')!==row.hash) return false;
  seo.longDescription=row.copy;
  const raw=product.seo||{};
  if (row.title) {
    const original = row.name + ' | SNERA';
    if (!raw.metaTitle || raw.metaTitle === original) seo.title = row.title;
    if (!raw.ogTitle || raw.ogTitle === original) seo.og.title = seo.title;
  }
  if (!raw.metaDescription || raw.metaDescription===row.oldMeta) seo.description=row.summary;
  if (!raw.ogDescription || raw.ogDescription===row.oldOg) seo.og.description=seo.description;
  // The reviewed cover alone is described; other gallery photos retain their alt text.
  if (!raw.imageAlt || raw.imageAlt===row.oldAlt) {
    const cover=seo.images.find(image=>image.url===row.cover);
    if (cover) { cover.alt=row.alt; if (seo.images[0]===cover) seo.imageAlt=seo.og.imageAlt=row.alt; }
  }
  const answer={q:row.q,a:row.a};
  seo.faq.unshift(answer); if (seo.inStock) seo.buyerTip=answer;
  seo.editorialRevision=row.revision || (row.title ? '2026-12-28T04:30:00Z' : '2026-12-27T22:20:00Z');
  return true;
}
module.exports=frameEditorial;
