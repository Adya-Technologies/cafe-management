import { UnitConversion } from '../../utils/units';

/**
 * Starter data for a restaurant or cafe in Nepal, offered to every branch.
 * Costs and prices are rough NPR estimates for the owner to adjust. Stock is never
 * included, because only the branch knows what it actually has.
 */

type Ingredient = [name: string, unit: string, unitCost: number];
type Dish = [name: string, price: number, description: string];

/** Keys must match the category options on the Inventory page (fe/app/admin/inventory/page.tsx). */
const INGREDIENTS: Record<string, Ingredient[]> = {
    Vegetables: [
        ['Onion', 'kg', 90],
        ['Potato', 'kg', 60],
        ['Tomato', 'kg', 90],
        ['Garlic', 'kg', 300],
        ['Ginger', 'kg', 200],
        ['Green chilli', 'kg', 150],
        ['Cabbage', 'kg', 60],
        ['Cauliflower', 'kg', 100],
        ['Carrot', 'kg', 100],
        ['Capsicum', 'kg', 160],
        ['Cucumber', 'kg', 80],
        ['Spinach (Palungo)', 'bundle', 30],
        ['Mustard greens (Rayo saag)', 'bundle', 30],
        ['Radish (Mula)', 'kg', 60],
        ['Green peas', 'kg', 160],
        ['French beans', 'kg', 120],
        ['Mushroom', 'kg', 400],
        ['Spring onion', 'bundle', 30],
        ['Coriander leaves', 'bundle', 20],
        ['Mint leaves', 'bundle', 20],
        ['Lettuce', 'kg', 200],
    ],
    Fruits: [
        ['Lemon', 'piece', 10],
        ['Banana', 'dozen', 140],
        ['Apple', 'kg', 300],
        ['Mango', 'kg', 180],
        ['Orange', 'kg', 180],
        ['Pomegranate', 'kg', 400],
    ],
    'Meat & Fish': [
        ['Chicken', 'kg', 450],
        ['Chicken boneless', 'kg', 650],
        ['Buff meat', 'kg', 650],
        ['Buff keema', 'kg', 650],
        ['Mutton (Khasi)', 'kg', 1500],
        ['Pork', 'kg', 600],
        ['Fish (Rohu)', 'kg', 500],
        ['Chicken sausage', 'packet', 350],
    ],
    'Dairy & Eggs': [
        ['Milk', 'litre', 110],
        ['Curd (Dahi)', 'litre', 160],
        ['Paneer', 'kg', 900],
        ['Butter', 'kg', 1200],
        ['Mozzarella cheese', 'kg', 1300],
        ['Fresh cream', 'litre', 600],
        ['Egg', 'piece', 17],
    ],
    'Rice, Flour & Grains': [
        ['Basmati rice', 'kg', 220],
        ['Jeera masino rice', 'kg', 110],
        ['Beaten rice (Chiura)', 'kg', 110],
        ['Wheat flour (Atta)', 'kg', 90],
        ['Refined flour (Maida)', 'kg', 90],
        ['Buckwheat flour (Phapar)', 'kg', 200],
        ['Millet flour (Kodo)', 'kg', 150],
        ['Semolina (Suji)', 'kg', 110],
        ['Corn flour', 'kg', 180],
    ],
    'Lentils & Beans': [
        ['Red lentil (Musuro)', 'kg', 190],
        ['Black lentil (Kalo mas)', 'kg', 230],
        ['Yellow lentil (Rahar)', 'kg', 280],
        ['Mung dal', 'kg', 220],
        ['Chickpeas (Kabuli chana)', 'kg', 230],
        ['Kidney beans (Rajma)', 'kg', 240],
        ['Soybean (Bhatmas)', 'kg', 180],
    ],
    'Noodles & Pasta': [
        ['Chowmein noodles', 'kg', 160],
        ['Thukpa noodles', 'kg', 170],
        ['Instant noodles', 'packet', 25],
        ['Pasta', 'kg', 300],
    ],
    'Spices & Herbs': [
        ['Salt', 'kg', 28],
        ['Turmeric powder', 'kg', 450],
        ['Cumin powder', 'kg', 900],
        ['Coriander powder', 'kg', 500],
        ['Red chilli powder', 'kg', 700],
        ['Garam masala', 'kg', 1400],
        ['Momo masala', 'packet', 60],
        ['Meat masala', 'packet', 60],
        ['Cumin seeds (Jeera)', 'kg', 900],
        ['Fenugreek seeds (Methi)', 'kg', 300],
        ['Timur (Sichuan pepper)', 'kg', 1800],
        ['Black pepper', 'kg', 1600],
        ['Cardamom', 'kg', 4500],
        ['Cinnamon', 'kg', 1200],
        ['Cloves', 'kg', 2200],
        ['Bay leaf', 'kg', 500],
    ],
    'Oil & Ghee': [
        ['Mustard oil', 'litre', 330],
        ['Sunflower oil', 'litre', 280],
        ['Soybean oil', 'litre', 250],
        ['Ghee', 'litre', 1200],
    ],
    'Sauces & Condiments': [
        ['Tomato ketchup', 'kg', 250],
        ['Soy sauce', 'bottle', 150],
        ['Chilli sauce', 'bottle', 150],
        ['Vinegar', 'bottle', 100],
        ['Mayonnaise', 'kg', 450],
        ['Pickle (Achar)', 'kg', 400],
    ],
    Bakery: [
        ['Bread loaf', 'packet', 80],
        ['Burger bun', 'piece', 20],
        ['Pizza base', 'piece', 50],
        ['Baking powder', 'kg', 400],
        ['Yeast', 'packet', 150],
    ],
    'Sugar & Sweeteners': [
        ['Sugar', 'kg', 110],
        ['Honey', 'kg', 800],
        ['Chocolate syrup', 'bottle', 450],
    ],
    'Tea & Coffee': [
        ['Tea leaves (CTC)', 'kg', 600],
        ['Green tea', 'packet', 250],
        ['Coffee beans', 'kg', 1800],
        ['Instant coffee', 'jar', 700],
    ],
    'Cold Drinks & Water': [
        ['Mineral water 1L', 'bottle', 18],
        ['Coca-Cola 250ml', 'bottle', 35],
        ['Sprite 250ml', 'bottle', 35],
        ['Fanta 250ml', 'bottle', 35],
        ['Soda water', 'bottle', 35],
    ],
    Frozen: [
        ['French fries (frozen)', 'kg', 380],
        ['Vanilla ice cream', 'litre', 450],
    ],
    'Dry Fruits & Nuts': [
        ['Peanuts', 'kg', 260],
        ['Cashew', 'kg', 1600],
        ['Raisins', 'kg', 700],
        ['Sesame seeds (Til)', 'kg', 400],
    ],
    'Packaging & Disposables': [
        ['Takeaway box', 'piece', 12],
        ['Paper cup', 'piece', 4],
        ['Carry bag', 'piece', 8],
        ['Tissue paper', 'packet', 60],
    ],
    'Cleaning & Fuel': [
        ['LPG gas cylinder', 'cylinder', 1910],
        ['Dishwashing liquid', 'litre', 250],
        ['Floor cleaner', 'litre', 250],
    ],
};

/** Kept under the Starter plan's 50 menu items. */
const DISHES: Record<string, Dish[]> = {
    Breakfast: [
        ['Puri Tarkari', 150, 'Fried puri with spiced potato curry'],
        ['Aloo Paratha', 150, 'Potato-stuffed flatbread with curd and pickle'],
        ['Masala Omelette', 120, 'Two-egg omelette with onion, tomato and chilli'],
        ['Bread Toast with Butter', 100, 'Toasted bread with butter'],
    ],
    Momo: [
        ['Veg Momo', 150, 'Steamed vegetable dumplings with achar'],
        ['Chicken Momo', 200, 'Steamed chicken dumplings with achar'],
        ['Buff Momo', 170, 'Steamed buff dumplings with achar'],
        ['Chicken C Momo', 250, 'Momo tossed in hot chilli sauce'],
        ['Chicken Jhol Momo', 240, 'Momo served in sesame-tomato soup'],
        ['Chicken Fried Momo', 230, 'Crispy fried chicken dumplings'],
    ],
    'Noodles & Thukpa': [
        ['Veg Chowmein', 140, 'Stir-fried noodles with vegetables'],
        ['Chicken Chowmein', 190, 'Stir-fried noodles with chicken'],
        ['Veg Thukpa', 160, 'Noodle soup with vegetables'],
        ['Chicken Thukpa', 210, 'Noodle soup with chicken'],
    ],
    'Rice & Khana Set': [
        ['Veg Khana Set', 280, 'Dal, bhat, tarkari, saag, papad and achar'],
        ['Chicken Khana Set', 400, 'Dal bhat set with chicken curry'],
        ['Mutton Khana Set', 550, 'Dal bhat set with mutton curry'],
        ['Veg Fried Rice', 160, 'Fried rice with vegetables'],
        ['Chicken Fried Rice', 220, 'Fried rice with chicken'],
        ['Chicken Biryani', 380, 'Basmati rice cooked with spiced chicken'],
    ],
    'Newari Khaja': [
        ['Samay Baji Set', 350, 'Chiura, choila, bhatmas, aloo and achar'],
        ['Buff Choila', 250, 'Spiced grilled buff with mustard oil'],
        ['Bara', 120, 'Black lentil pancake'],
        ['Chatamari', 180, 'Rice-flour crepe with egg and keema topping'],
    ],
    Snacks: [
        ['Chicken Chilli', 320, 'Fried chicken tossed with capsicum and onion'],
        ['Paneer Chilli', 300, 'Fried paneer tossed with capsicum and onion'],
        ['Chicken Sekuwa', 300, 'Nepali-style grilled spiced chicken'],
        ['Chatpate', 80, 'Spicy puffed rice and noodle mix'],
        ['French Fries', 160, 'Crispy potato fries with ketchup'],
        ['Veg Pakoda', 140, 'Deep-fried vegetable fritters'],
    ],
    'Burger, Pizza & Sandwich': [
        ['Chicken Burger', 250, 'Chicken patty with lettuce and mayonnaise'],
        ['Veg Sandwich', 150, 'Vegetable sandwich with fries'],
        ['Margherita Pizza', 380, 'Tomato, mozzarella and herbs'],
        ['Chicken Pizza', 480, 'Chicken, capsicum and mozzarella'],
    ],
    'Tea & Coffee': [
        ['Milk Tea', 40, 'Nepali chiya with milk'],
        ['Masala Tea', 50, 'Milk tea with cardamom, clove and cinnamon'],
        ['Black Tea', 25, 'Black tea with sugar'],
        ['Lemon Tea', 40, 'Black tea with lemon'],
        ['Americano', 150, 'Espresso with hot water'],
        ['Cafe Latte', 200, 'Espresso with steamed milk'],
        ['Cappuccino', 200, 'Espresso with milk foam'],
    ],
    'Cold Drinks': [
        ['Sweet Lassi', 120, 'Chilled sweet yoghurt drink'],
        ['Fresh Lemon Soda', 100, 'Lemon with soda water'],
        ['Cold Coffee', 220, 'Iced coffee blended with milk'],
        ['Coke / Fanta / Sprite', 70, 'Chilled 250 ml bottle'],
    ],
    Desserts: [
        ['Juju Dhau', 100, 'Creamy sweet curd from Bhaktapur'],
        ['Kheer', 120, 'Rice pudding with milk and dry fruits'],
    ],
};

/**
 * Typical kitchen units, as "1 from = quantity to". Rough averages for the owner to adjust.
 * Kg/gram, litre/ml, dozen/piece and spoon/cup volumes are built in (see utils/units.ts).
 */
const TYPICAL_UNITS: Record<string, string> = {
    Onion: 'piece=100 gram',
    Potato: 'piece=120 gram',
    Tomato: 'piece=90 gram, piece=8 slice',
    Garlic: 'clove=5 gram',
    Ginger: 'teaspoon=5 gram',
    'Green chilli': 'piece=5 gram',
    Cabbage: 'piece=1000 gram',
    Cauliflower: 'piece=800 gram',
    Carrot: 'piece=80 gram',
    Capsicum: 'piece=120 gram',
    Cucumber: 'piece=250 gram, piece=20 slice',
    'Spinach (Palungo)': 'bundle=250 gram',
    'Mustard greens (Rayo saag)': 'bundle=300 gram',
    'Radish (Mula)': 'piece=250 gram',
    'Green peas': 'cup=145 gram',
    'French beans': 'cup=100 gram',
    Mushroom: 'piece=15 gram',
    'Spring onion': 'bundle=100 gram',
    'Coriander leaves': 'bundle=50 gram',
    'Mint leaves': 'bundle=50 gram',
    Lettuce: 'piece=300 gram',
    Lemon: 'piece=30 ml, piece=8 slice',
    Apple: 'kg=6 piece, piece=8 slice',
    Mango: 'piece=250 gram',
    Orange: 'piece=150 gram',
    Pomegranate: 'piece=300 gram',
    'Fish (Rohu)': 'piece=100 gram',
    'Chicken sausage': 'packet=10 piece',
    Paneer: 'piece=20 gram',
    Butter: 'teaspoon=5 gram',
    'Mozzarella cheese': 'cup=110 gram',
    'Basmati rice': 'cup=190 gram',
    'Jeera masino rice': 'cup=190 gram',
    'Beaten rice (Chiura)': 'cup=90 gram',
    'Wheat flour (Atta)': 'cup=125 gram',
    'Refined flour (Maida)': 'cup=125 gram',
    'Buckwheat flour (Phapar)': 'cup=125 gram',
    'Millet flour (Kodo)': 'cup=125 gram',
    'Semolina (Suji)': 'cup=170 gram',
    'Corn flour': 'tablespoon=8 gram',
    'Red lentil (Musuro)': 'cup=190 gram',
    'Black lentil (Kalo mas)': 'cup=200 gram',
    'Yellow lentil (Rahar)': 'cup=200 gram',
    'Mung dal': 'cup=200 gram',
    'Chickpeas (Kabuli chana)': 'cup=190 gram',
    'Kidney beans (Rajma)': 'cup=180 gram',
    'Soybean (Bhatmas)': 'cup=185 gram',
    Pasta: 'cup=100 gram',
    Salt: 'teaspoon=6 gram',
    'Turmeric powder': 'teaspoon=3 gram',
    'Cumin powder': 'teaspoon=2.5 gram',
    'Coriander powder': 'teaspoon=2 gram',
    'Red chilli powder': 'teaspoon=2.5 gram',
    'Garam masala': 'teaspoon=2.5 gram',
    'Momo masala': 'packet=50 gram, teaspoon=2.5 gram',
    'Meat masala': 'packet=50 gram, teaspoon=2.5 gram',
    'Cumin seeds (Jeera)': 'teaspoon=2 gram',
    'Fenugreek seeds (Methi)': 'teaspoon=4 gram',
    'Timur (Sichuan pepper)': 'teaspoon=1.5 gram',
    'Black pepper': 'teaspoon=2.5 gram',
    Cardamom: 'piece=0.3 gram',
    Cinnamon: 'piece=3 gram',
    Cloves: 'piece=0.1 gram',
    'Bay leaf': 'piece=0.5 gram',
    'Tomato ketchup': 'tablespoon=17 gram',
    'Soy sauce': 'bottle=650 ml',
    'Chilli sauce': 'bottle=650 ml',
    Vinegar: 'bottle=650 ml',
    Mayonnaise: 'tablespoon=14 gram',
    'Pickle (Achar)': 'tablespoon=15 gram',
    'Bread loaf': 'packet=16 slice',
    'Baking powder': 'teaspoon=4 gram',
    Yeast: 'packet=100 gram, teaspoon=3 gram',
    Sugar: 'teaspoon=4 gram',
    Honey: 'tablespoon=21 gram',
    'Chocolate syrup': 'bottle=600 ml',
    'Tea leaves (CTC)': 'teaspoon=2 gram',
    'Green tea': 'packet=25 piece',
    'Coffee beans': 'tablespoon=5 gram',
    'Instant coffee': 'jar=100 gram, teaspoon=2 gram',
    'Mineral water 1L': 'bottle=1 litre',
    'Coca-Cola 250ml': 'bottle=250 ml',
    'Sprite 250ml': 'bottle=250 ml',
    'Fanta 250ml': 'bottle=250 ml',
    'Soda water': 'bottle=250 ml',
    'Vanilla ice cream': 'scoop=65 ml',
    Peanuts: 'cup=145 gram',
    Cashew: 'piece=1.5 gram',
    Raisins: 'tablespoon=10 gram',
    'Sesame seeds (Til)': 'tablespoon=9 gram',
};

const parseUnits = (text = ''): UnitConversion[] =>
    text
        .split(', ')
        .filter(Boolean)
        .map((part) => {
            const [, from, quantity, to] = /^(\w+)=([\d.]+) (\w+)$/.exec(part) as RegExpExecArray;
            return { from, quantity: Number(quantity), to };
        });

export const STARTER_INVENTORY = Object.entries(INGREDIENTS).flatMap(([category, rows]) =>
    rows.map(([name, unit, unitCost]) => ({
        name,
        category,
        unit,
        unitCost,
        unitConversions: parseUnits(TYPICAL_UNITS[name]),
    }))
);

export const STARTER_MENU = Object.entries(DISHES).flatMap(([category, rows]) =>
    rows.map(([name, price, description]) => ({ name, category, price, description }))
);
