/** Fictional demonstration data for Lucknow. Every business, person and product here is invented. */

export const CITY = { name: "Lucknow", slug: "lucknow", state: "Uttar Pradesh", lat: 26.8467, lng: 80.9462 };

export const ZONES = [
  { name: "Hazratganj", slug: "hazratganj", lat: 26.8505, lng: 80.9466, radius: 3.5 },
  { name: "Gomti Nagar", slug: "gomti-nagar", lat: 26.8559, lng: 81.0076, radius: 4.5 },
  { name: "Aliganj", slug: "aliganj", lat: 26.8915, lng: 80.9414, radius: 3.5 },
  { name: "Indira Nagar", slug: "indira-nagar", lat: 26.8790, lng: 80.9990, radius: 3.5 },
  { name: "Alambagh", slug: "alambagh", lat: 26.8137, lng: 80.9050, radius: 4 },
  { name: "Aminabad", slug: "aminabad", lat: 26.8435, lng: 80.9247, radius: 2.5 },
];

export const CATEGORIES: { name: string; slug: string; icon: string; color: string; rx?: boolean }[] = [
  { name: "Pain & Fever", slug: "pain-fever", icon: "thermometer", color: "#fdecea" },
  { name: "Cold & Cough", slug: "cold-cough", icon: "wind", color: "#e8f1fd" },
  { name: "Diabetes Care", slug: "diabetes-care", icon: "droplet", color: "#e9f7ef", rx: true },
  { name: "Heart Care", slug: "heart-care", icon: "heart-pulse", color: "#fdecef", rx: true },
  { name: "Antibiotics", slug: "antibiotics", icon: "shield", color: "#eef0fb", rx: true },
  { name: "Stomach & Digestion", slug: "stomach-digestion", icon: "soup", color: "#fff5e6" },
  { name: "Vitamins & Supplements", slug: "vitamins-supplements", icon: "sparkles", color: "#fff8db" },
  { name: "Personal Care", slug: "personal-care", icon: "sparkle", color: "#f3ecfb" },
  { name: "Skin Care", slug: "skin-care", icon: "flower", color: "#fdeff6" },
  { name: "Baby & Mother Care", slug: "baby-mother-care", icon: "baby", color: "#e6f7f8" },
  { name: "Ayurveda", slug: "ayurveda", icon: "leaf", color: "#eef7e6" },
  { name: "Healthcare Devices", slug: "healthcare-devices", icon: "activity", color: "#e8f4fb" },
  { name: "First Aid", slug: "first-aid", icon: "cross", color: "#fdecea" },
  { name: "Eye & Ear Care", slug: "eye-ear-care", icon: "eye", color: "#eaf3fb" },
  { name: "Oral Care", slug: "oral-care", icon: "smile", color: "#e9f7f3" },
  { name: "Allergy", slug: "allergy", icon: "flower-2", color: "#f6f2e6" },
  { name: "Thyroid Care", slug: "thyroid-care", icon: "gauge", color: "#efeafb", rx: true },
  { name: "Women's Health", slug: "womens-health", icon: "venus", color: "#fdeef3" },
  { name: "Elderly Care", slug: "elderly-care", icon: "hand-heart", color: "#f1efe9" },
  { name: "Fitness & Nutrition", slug: "fitness-nutrition", icon: "dumbbell", color: "#e8f6ee" },
];

/** [categorySlug, composition, strength, form, packSize, mrp, rx] */
export const PRODUCT_TEMPLATES: [string, string, string, string, string, number, boolean][] = [
  ["pain-fever", "Paracetamol", "500 mg", "Tablet", "Strip of 15 tablets", 32, false],
  ["pain-fever", "Paracetamol", "650 mg", "Tablet", "Strip of 15 tablets", 34, false],
  ["pain-fever", "Ibuprofen", "400 mg", "Tablet", "Strip of 15 tablets", 28, false],
  ["pain-fever", "Diclofenac Gel", "1% w/w", "Gel", "Tube of 30 g", 110, false],
  ["pain-fever", "Paracetamol Suspension", "120 mg/5 ml", "Syrup", "Bottle of 60 ml", 45, false],
  ["cold-cough", "Cetirizine", "10 mg", "Tablet", "Strip of 10 tablets", 22, false],
  ["cold-cough", "Ambroxol Syrup", "30 mg/5 ml", "Syrup", "Bottle of 100 ml", 98, false],
  ["cold-cough", "Menthol Vapour Rub", "", "Ointment", "Jar of 25 g", 75, false],
  ["cold-cough", "Saline Nasal Spray", "0.65%", "Spray", "Bottle of 20 ml", 85, false],
  ["cold-cough", "Herbal Lozenges", "", "Lozenge", "Pack of 20", 60, false],
  ["diabetes-care", "Metformin", "500 mg", "Tablet", "Strip of 20 tablets", 38, true],
  ["diabetes-care", "Metformin SR", "1000 mg", "Tablet", "Strip of 15 tablets", 72, true],
  ["diabetes-care", "Glimepiride", "1 mg", "Tablet", "Strip of 10 tablets", 55, true],
  ["diabetes-care", "Glucose Test Strips", "", "Strips", "Box of 50", 899, false],
  ["diabetes-care", "Sugar-free Sweetener", "", "Pellets", "Pack of 300", 180, false],
  ["heart-care", "Amlodipine", "5 mg", "Tablet", "Strip of 15 tablets", 42, true],
  ["heart-care", "Telmisartan", "40 mg", "Tablet", "Strip of 10 tablets", 96, true],
  ["heart-care", "Atorvastatin", "10 mg", "Tablet", "Strip of 15 tablets", 115, true],
  ["heart-care", "Omega-3 Fish Oil", "1000 mg", "Capsule", "Bottle of 60", 450, false],
  ["antibiotics", "Amoxicillin", "500 mg", "Capsule", "Strip of 10 capsules", 89, true],
  ["antibiotics", "Azithromycin", "500 mg", "Tablet", "Strip of 3 tablets", 119, true],
  ["antibiotics", "Cefixime", "200 mg", "Tablet", "Strip of 10 tablets", 145, true],
  ["stomach-digestion", "Pantoprazole", "40 mg", "Tablet", "Strip of 15 tablets", 128, true],
  ["stomach-digestion", "Oral Rehydration Salts", "", "Powder", "Pack of 10 sachets", 70, false],
  ["stomach-digestion", "Antacid Liquid", "", "Suspension", "Bottle of 170 ml", 115, false],
  ["stomach-digestion", "Isabgol Husk", "", "Powder", "Pack of 100 g", 120, false],
  ["stomach-digestion", "Probiotic Sachet", "", "Sachet", "Pack of 10", 160, false],
  ["vitamins-supplements", "Vitamin C", "500 mg", "Chewable Tablet", "Bottle of 60", 299, false],
  ["vitamins-supplements", "Vitamin D3", "1000 IU", "Softgel", "Bottle of 60", 349, false],
  ["vitamins-supplements", "Multivitamin", "", "Tablet", "Bottle of 30", 399, false],
  ["vitamins-supplements", "Calcium + Vitamin D3", "", "Tablet", "Strip of 15 tablets", 125, false],
  ["vitamins-supplements", "Zinc", "50 mg", "Tablet", "Bottle of 60", 240, false],
  ["vitamins-supplements", "Iron + Folic Acid", "", "Tablet", "Strip of 15 tablets", 65, false],
  ["personal-care", "Hand Sanitiser", "70% alcohol", "Liquid", "Bottle of 500 ml", 220, false],
  ["personal-care", "Antiseptic Liquid", "", "Liquid", "Bottle of 250 ml", 160, false],
  ["personal-care", "Moisturising Body Lotion", "", "Lotion", "Bottle of 400 ml", 350, false],
  ["personal-care", "Herbal Shampoo", "", "Shampoo", "Bottle of 200 ml", 199, false],
  ["skin-care", "Sunscreen SPF 50", "", "Cream", "Tube of 50 g", 499, false],
  ["skin-care", "Calamine Lotion", "", "Lotion", "Bottle of 100 ml", 95, false],
  ["skin-care", "Aloe Vera Gel", "", "Gel", "Tube of 150 g", 180, false],
  ["skin-care", "Clotrimazole Cream", "1% w/w", "Cream", "Tube of 15 g", 78, false],
  ["baby-mother-care", "Baby Diapers (Medium)", "", "Diaper", "Pack of 40", 699, false],
  ["baby-mother-care", "Baby Massage Oil", "", "Oil", "Bottle of 200 ml", 240, false],
  ["baby-mother-care", "Baby Wipes", "", "Wipes", "Pack of 72", 199, false],
  ["baby-mother-care", "Maternal Nutrition Drink", "", "Powder", "Jar of 400 g", 520, false],
  ["ayurveda", "Ashwagandha", "", "Capsule", "Bottle of 60", 299, false],
  ["ayurveda", "Triphala Churna", "", "Powder", "Pack of 100 g", 110, false],
  ["ayurveda", "Chyawanprash", "", "Paste", "Jar of 500 g", 260, false],
  ["ayurveda", "Tulsi Drops", "", "Drops", "Bottle of 30 ml", 150, false],
  ["healthcare-devices", "Digital Thermometer", "", "Device", "1 unit", 299, false],
  ["healthcare-devices", "Pulse Oximeter", "", "Device", "1 unit", 1299, false],
  ["healthcare-devices", "Blood Pressure Monitor", "", "Device", "1 unit", 2199, false],
  ["healthcare-devices", "Glucometer Kit", "", "Device", "1 kit", 1199, false],
  ["first-aid", "Adhesive Bandages", "", "Bandage", "Pack of 100", 140, false],
  ["first-aid", "Sterile Gauze Swabs", "", "Gauze", "Pack of 25", 90, false],
  ["first-aid", "Povidone-Iodine Ointment", "5% w/w", "Ointment", "Tube of 20 g", 85, false],
  ["first-aid", "Crepe Bandage", "10 cm", "Bandage", "1 roll", 120, false],
  ["eye-ear-care", "Lubricating Eye Drops", "", "Drops", "Bottle of 10 ml", 145, false],
  ["eye-ear-care", "Ear Wax Removal Drops", "", "Drops", "Bottle of 10 ml", 99, false],
  ["oral-care", "Sensitivity Toothpaste", "", "Toothpaste", "Tube of 100 g", 165, false],
  ["oral-care", "Antiseptic Mouthwash", "", "Mouthwash", "Bottle of 250 ml", 155, false],
  ["oral-care", "Soft Toothbrush", "", "Toothbrush", "Pack of 2", 99, false],
  ["allergy", "Levocetirizine", "5 mg", "Tablet", "Strip of 10 tablets", 48, false],
  ["allergy", "Fexofenadine", "120 mg", "Tablet", "Strip of 10 tablets", 185, true],
  ["thyroid-care", "Levothyroxine", "50 mcg", "Tablet", "Bottle of 100", 165, true],
  ["thyroid-care", "Levothyroxine", "25 mcg", "Tablet", "Bottle of 100", 140, true],
  ["womens-health", "Cranberry Supplement", "", "Capsule", "Bottle of 30", 425, false],
  ["womens-health", "Intimate Wash", "", "Liquid", "Bottle of 100 ml", 199, false],
  ["elderly-care", "Adult Diapers (Large)", "", "Diaper", "Pack of 10", 549, false],
  ["elderly-care", "Joint Support Supplement", "", "Tablet", "Bottle of 60", 599, false],
  ["elderly-care", "Walking Stick", "", "Device", "1 unit", 650, false],
  ["fitness-nutrition", "Whey Protein", "", "Powder", "Jar of 1 kg", 2499, false],
  ["fitness-nutrition", "Electrolyte Drink Mix", "", "Powder", "Pack of 10 sachets", 199, false],
  ["fitness-nutrition", "Peanut Butter (Unsweetened)", "", "Spread", "Jar of 500 g", 299, false],
];

export const BRAND_NAMES = [
  "Aurevia", "Belmora", "Calvina", "Dentrix", "Elvora", "Fenlix", "Glimora", "Hevana", "Ivelle", "Jovira", "Kalvex", "Lumora",
  "Medvia", "Nuvaro", "Orvella", "Pelix", "Quvera", "Revora", "Solvane", "Travix", "Unvera", "Velmora", "Wellora", "Xelvia", "Zelmora",
];

export const MANUFACTURERS = [
  "Gomti Pharma Labs (Demo)", "Awadh Lifesciences (Demo)", "Northstar Remedies (Demo)", "Riverbank Healthcare (Demo)", "Sunrise Formulations (Demo)",
  "Kesar Herbals (Demo)", "Bluepeak Devices (Demo)", "Lotus Wellness (Demo)", "Meridian Generics (Demo)", "Saffron Nutrition (Demo)", "Crescent Biotech (Demo)", "Greenfield Personal Care (Demo)",
];

export const VENDORS = [
  { name: "Ganj Care Pharmacy", owner: "Ravi Verma", zone: "hazratganj", lat: 26.8512, lng: 80.9452, type: "retail", status: "approved", h24: true },
  { name: "Gomti Wellness Chemists", owner: "Neha Srivastava", zone: "gomti-nagar", lat: 26.8547, lng: 81.0021, type: "retail", status: "approved", h24: true },
  { name: "Aliganj Medicos", owner: "Arjun Mishra", zone: "aliganj", lat: 26.8932, lng: 80.9401, type: "retail", status: "approved", h24: false },
  { name: "Indira Health Point", owner: "Pooja Tiwari", zone: "indira-nagar", lat: 26.8775, lng: 81.0012, type: "retail", status: "approved", h24: true },
  { name: "Alambagh Lifeline Pharmacy", owner: "Sanjay Yadav", zone: "alambagh", lat: 26.8150, lng: 80.9071, type: "retail", status: "approved", h24: false },
  { name: "Aminabad Family Chemist", owner: "Fatima Siddiqui", zone: "aminabad", lat: 26.8441, lng: 80.9262, type: "retail", status: "approved", h24: false },
  { name: "Vibhuti Khand MedStore", owner: "Karan Saxena", zone: "gomti-nagar", lat: 26.8636, lng: 80.9998, type: "retail", status: "approved", h24: false },
  { name: "Kapoorthala Pharmacy Plus", owner: "Meera Pandey", zone: "aliganj", lat: 26.8855, lng: 80.9493, type: "retail", status: "approved", h24: false },
  { name: "Awadh Wholesale Drug House", owner: "Imran Khan", zone: "aminabad", lat: 26.8460, lng: 80.9231, type: "wholesale", status: "approved", h24: false },
  { name: "Charbagh New Pharmacy", owner: "Deepak Gupta", zone: "hazratganj", lat: 26.8320, lng: 80.9220, type: "retail", status: "pending", h24: false },
] as const;

export const FIRST_NAMES = ["Amit", "Rohit", "Vikas", "Suresh", "Manoj", "Rahul", "Ankit", "Nitin", "Sunil", "Pankaj", "Ajay", "Vivek", "Rakesh", "Dinesh", "Gaurav", "Harsh", "Mohit", "Sachin", "Tarun", "Yash"];
export const LAST_NAMES = ["Kumar", "Singh", "Yadav", "Verma", "Sharma", "Gupta", "Mishra", "Pandey", "Tiwari", "Shukla"];

export const LABS = [
  { name: "Lucknow Diagnostic Centre (Demo)", accreditation: "NABL (demo placeholder)", lat: 26.8530, lng: 80.9480 },
  { name: "Gomti PathLabs (Demo)", accreditation: "NABL (demo placeholder)", lat: 26.8580, lng: 81.0050 },
  { name: "Aliganj Health Labs (Demo)", accreditation: "ISO 15189 (demo placeholder)", lat: 26.8900, lng: 80.9430 },
  { name: "CityCare Imaging & Labs (Demo)", accreditation: "NABL (demo placeholder)", lat: 26.8790, lng: 80.9970 },
  { name: "Alambagh Path Centre (Demo)", accreditation: null, lat: 26.8160, lng: 80.9060 },
];

/** [name, category, sampleType, parameters, mrp, preparation, reportHours, popular] */
export const LAB_TESTS: [string, string, string, number, number, string | null, number, boolean][] = [
  ["Complete Blood Count (CBC)", "Blood", "Blood", 24, 450, null, 12, true],
  ["Fasting Blood Sugar", "Diabetes", "Blood", 1, 150, "Fasting for 8–10 hours is usually advised", 8, true],
  ["Post Prandial Blood Sugar", "Diabetes", "Blood", 1, 150, "Sample 2 hours after a meal", 8, false],
  ["HbA1c (Glycated Haemoglobin)", "Diabetes", "Blood", 1, 550, null, 24, true],
  ["Thyroid Profile (T3, T4, TSH)", "Thyroid", "Blood", 3, 650, null, 24, true],
  ["TSH (Ultrasensitive)", "Thyroid", "Blood", 1, 350, null, 24, false],
  ["Lipid Profile", "Heart", "Blood", 8, 700, "Fasting for 10–12 hours is usually advised", 24, true],
  ["Liver Function Test (LFT)", "Liver", "Blood", 11, 800, null, 24, true],
  ["Kidney Function Test (KFT)", "Kidney", "Blood", 9, 850, null, 24, true],
  ["Serum Creatinine", "Kidney", "Blood", 1, 250, null, 12, false],
  ["Urine Routine & Microscopy", "Urine", "Urine", 20, 200, "First morning sample preferred", 12, true],
  ["Urine Culture", "Urine", "Urine", 1, 750, "Sterile container required", 72, false],
  ["Vitamin D (25-OH)", "Vitamins", "Blood", 1, 1400, null, 24, true],
  ["Vitamin B12", "Vitamins", "Blood", 1, 1100, null, 24, true],
  ["Iron Studies", "Blood", "Blood", 4, 950, null, 24, false],
  ["C-Reactive Protein (CRP)", "Infection", "Blood", 1, 500, null, 12, false],
  ["Dengue NS1 Antigen", "Infection", "Blood", 1, 700, null, 12, false],
  ["Malaria Antigen", "Infection", "Blood", 1, 450, null, 12, false],
  ["Typhoid (Widal)", "Infection", "Blood", 4, 300, null, 12, false],
  ["ESR", "Blood", "Blood", 1, 150, null, 8, false],
  ["Uric Acid", "Kidney", "Blood", 1, 250, null, 12, false],
  ["Calcium (Serum)", "Bone", "Blood", 1, 250, null, 12, false],
  ["Electrolytes (Na, K, Cl)", "Kidney", "Blood", 3, 450, null, 12, false],
  ["Blood Group & Rh", "Blood", "Blood", 2, 150, null, 8, false],
  ["Prothrombin Time (PT/INR)", "Blood", "Blood", 2, 450, null, 12, false],
  ["Stool Routine", "Stool", "Stool", 12, 250, "Clean container required", 24, false],
  ["Testosterone (Total)", "Hormones", "Blood", 1, 900, "Morning sample preferred", 24, false],
  ["Prolactin", "Hormones", "Blood", 1, 700, null, 24, false],
  ["HIV 1 & 2 Antibody", "Infection", "Blood", 1, 600, "Counselling available on request", 24, false],
  ["Hepatitis B Surface Antigen", "Infection", "Blood", 1, 450, null, 24, false],
];

/** [name, includes (test names), mrp] */
export const PACKAGES: [string, string[], number][] = [
  ["Essential Full Body Checkup", ["Complete Blood Count (CBC)", "Fasting Blood Sugar", "Lipid Profile", "Liver Function Test (LFT)", "Kidney Function Test (KFT)", "Urine Routine & Microscopy"], 2499],
  ["Advanced Full Body Checkup", ["Complete Blood Count (CBC)", "HbA1c (Glycated Haemoglobin)", "Lipid Profile", "Liver Function Test (LFT)", "Kidney Function Test (KFT)", "Thyroid Profile (T3, T4, TSH)", "Vitamin D (25-OH)", "Vitamin B12"], 4499],
  ["Diabetes Care Package", ["Fasting Blood Sugar", "Post Prandial Blood Sugar", "HbA1c (Glycated Haemoglobin)", "Kidney Function Test (KFT)", "Urine Routine & Microscopy"], 1799],
  ["Heart Health Package", ["Lipid Profile", "C-Reactive Protein (CRP)", "Electrolytes (Na, K, Cl)", "Fasting Blood Sugar"], 1999],
  ["Thyroid Wellness Package", ["Thyroid Profile (T3, T4, TSH)", "Complete Blood Count (CBC)", "Vitamin D (25-OH)"], 1599],
  ["Women's Wellness Package", ["Complete Blood Count (CBC)", "Thyroid Profile (T3, T4, TSH)", "Iron Studies", "Vitamin D (25-OH)", "Calcium (Serum)"], 2999],
  ["Senior Citizen Package", ["Complete Blood Count (CBC)", "Kidney Function Test (KFT)", "Liver Function Test (LFT)", "Lipid Profile", "HbA1c (Glycated Haemoglobin)", "Calcium (Serum)", "Vitamin D (25-OH)"], 3999],
  ["Fever Panel", ["Complete Blood Count (CBC)", "Dengue NS1 Antigen", "Malaria Antigen", "Typhoid (Widal)", "C-Reactive Protein (CRP)"], 1899],
  ["Vitamin Deficiency Package", ["Vitamin D (25-OH)", "Vitamin B12", "Iron Studies", "Calcium (Serum)"], 2799],
  ["Kidney Care Package", ["Kidney Function Test (KFT)", "Electrolytes (Na, K, Cl)", "Uric Acid", "Urine Routine & Microscopy"], 1499],
];

export const SPECIALIZATIONS = [
  "General Physician", "Paediatrician", "Gynaecologist", "Dermatologist", "Cardiologist", "Orthopaedist", "ENT Specialist", "Diabetologist",
  "Dentist", "Ophthalmologist", "Psychiatrist", "Gastroenterologist",
];

export const BLOG_CATEGORIES = [
  "General Health", "Diabetes", "Heart Health", "Nutrition", "Fitness", "Women's Health", "Men's Health", "Mental Wellness", "Child Care",
  "Senior Citizen Health", "Seasonal Illnesses", "Ayurveda", "Preventive Healthcare",
];

/** Short, general wellness pieces. Demo content: must be replaced with medically reviewed articles before launch. */
export const POSTS: [string, string, string][] = [
  ["General Health", "Why staying hydrated matters every day", "Water supports many everyday body functions. This demo article covers simple habits such as carrying a bottle and noticing thirst cues."],
  ["Diabetes", "Questions to ask your doctor about blood sugar checks", "A checklist of questions you can take to your next appointment about home monitoring, records and follow-up visits."],
  ["Heart Health", "Everyday habits that support heart health", "Regular activity, balanced meals and routine check-ups are commonly recommended. Talk to your doctor about what suits you."],
  ["Nutrition", "Building a balanced Indian thali", "How to think about vegetables, pulses, grains and curd on one plate — a general guide, not a diet plan."],
  ["Fitness", "Starting a walking routine safely", "Tips for easing into regular walks: comfortable shoes, gradual increases and listening to your body."],
  ["Women's Health", "Preparing for a routine health check-up", "What to carry, what to ask and how to keep your records organised for routine visits."],
  ["Men's Health", "Why men often skip check-ups — and why they shouldn't", "Common reasons people delay preventive visits and simple ways to plan them."],
  ["Mental Wellness", "Small steps for better sleep", "Consistent sleep times, limiting screens before bed and a calm routine are widely suggested starting points."],
  ["Child Care", "Keeping a child's health records organised", "A simple system for vaccination cards, prescriptions and growth records."],
  ["Senior Citizen Health", "Medicine organisation tips for older adults", "Pill organisers, written schedules and regular reviews with a pharmacist or doctor."],
  ["Seasonal Illnesses", "Monsoon hygiene basics", "Clean drinking water, hand washing and avoiding stagnant water around the home during the rainy season."],
  ["Ayurveda", "Understanding Ayurvedic product labels", "How to read ingredient lists and why to consult a qualified practitioner before starting anything new."],
  ["Preventive Healthcare", "How often should you get routine blood tests?", "General factors doctors consider when suggesting routine tests, and why the answer differs by person."],
  ["General Health", "Reading a medicine label: a quick guide", "Where to find the composition, batch number, expiry date and storage instructions on a pack."],
  ["Nutrition", "Smart snacking at work", "Ideas for convenient snacks and planning ahead on busy days."],
];
