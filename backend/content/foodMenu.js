// The hotel's printed "Room Service & Café" menu: sections and dishes in print order, prices in rupees.
// updateMenu.js puts this list into the database. `was` = the older section name it replaces.
// Each dish: [name, price, short description (optional)]. All dishes are vegetarian.
module.exports = [
    { name: 'Hot & Cold Beverages', was: 'Drinks & Beverages', items: [
        ['Tea', 25],
        ['Black Tea', 20],
        ['Lemon Tea', 30],
        ['Green Tea', 30],
        ['Hot Coffee', 50, 'Coffee made with hot milk.'],
        ['Americano', 35],
        ['Cold Coffee', 100, 'Chilled milk coffee with crushed ice and chocolate syrup.'],
        ['Cold Coffee with Ice Cream', 125, 'Cold coffee with a scoop of vanilla or chocolate ice cream.'],
        ['Hot Chocolate Drink', 130],
        ['Oreo Shake', 120, 'Thick, creamy shake blended with Oreo.'],
        ['Strawberry Shake', 140],
        ['Chocolate Shake', 140],
        ['Buttermilk (Chaas)', 50, 'Light, cool buttermilk made with fresh curd and a hint of spices.'],
        ['Sweet Lassi', 80, 'Thick, creamy lassi made with fresh curd.'],
        ['Fresh Lime Soda', 60],
        ['Virgin Mojito', 140],
        ['ABC Juice (Apple Beet Carrot)', 120],
        ['Seasonal Fresh Fruit Juice', 100]
    ] },
    { name: 'Soups', items: [
        ['Veg Manchow Soup', 110, 'Spicy.'],
        ['Hot & Sour Soup', 120, 'Tangy and spicy, Indo-Chinese style.'],
        ['Sweet Corn Soup', 110, 'Mild and creamy soup with sweet corn.']
    ] },
    { name: 'Maggi', items: [
        ['Plain Maggi', 60],
        ['Masala Maggi', 70],
        ['Plain Cheese Maggi', 75],
        ['Peri Peri Maggi', 75],
        ['Veggie Delight Maggi', 90, 'Maggi loaded with capsicum, carrots, onions and green peas.'],
        ['Veggie Cheese Maggi', 110, 'Maggi with fresh vegetables and plenty of melted cheese.']
    ] },
    { name: 'Quick Snacks', was: 'Snacks', items: [
        ['Garlic Bread', 140],
        ['French Fries', 90, 'Crispy golden fries.'],
        ['Peri Peri Fries', 110, 'Fries tossed in spicy peri peri masala.'],
        ['Chilli Potato', 150, 'Fried potatoes in spicy chilli sauce.'],
        ['Veg Cutlet', 140],
        ['Veg Spring Roll', 120, 'Crispy rolls filled with veggies, cut into 8 pieces.'],
        ['Paneer Pakora', 140]
    ] },
    { name: 'Sandwiches & Rolls', was: 'Burger & Sandwiches', items: [
        ['Veg Sandwich', 80, 'Toasted sandwich with a fresh veggie filling.'],
        ['Veg Cheez Sandwich', 100, 'Veg sandwich loaded with melted cheese.'],
        ['Corn Cheez Sandwich', 100],
        ['Paneer Sandwich', 140],
        ['Paneer Cheez Sandwich', 160],
        ['Club Sandwich (Triple Layer)', 180, 'Three-layer veg sandwich, filling and crunchy.'],
        ['Veg Roll', 120],
        ['Paneer Roll', 150]
    ] },
    { name: 'Pasta', items: [
        ['White Sauce Pasta', 200, 'Creamy, cheesy pasta.'],
        ['Red Sauce Pasta', 200, 'Tangy tomato pasta with herbs.'],
        ['Chilli Garlic Pasta', 210],
        ['Pink Sauce Pasta', 210],
        ['Aglio Olio Pasta', 200],
        ['Cheese Loaded Pasta', 235]
    ] },
    { name: 'Pizza', was: 'Pizza & Pasta', items: [
        ['Margherita Pizza', 150, 'Classic cheese pizza with a soft base.'],
        ['Veg Pizza', 180],
        ['Corn Cheese Pizza', 160, 'Sweet corn on a cheesy pizza.'],
        ['Paneer Tikka Pizza', 210]
    ] },
    { name: 'Burgers', items: [
        ['Veg Burger', 80, 'Crispy veg patty with sauces in a soft bun.'],
        ['Paneer Burger', 100],
        ['Paneer Cheese Burger', 125],
        ['Cheese Burst Burger', 120]
    ] },
    { name: 'Chinese Starters', was: 'Starters', items: [
        ['Chilli Paneer (Dry)', 180, 'Paneer tossed in spicy chilli sauce.'],
        ['Chilli Mushroom', 160, 'Mushrooms tossed in spicy Chinese sauce.'],
        ['Veg Manchurian (Gravy)', 150, 'Veg balls in a spicy sauce.']
    ] },
    { name: 'Noodles & Fried Rice', was: 'Chinese', items: [
        ['Hakka Noodles', 140, 'Classic Indo-Chinese noodles.'],
        ['Singapore Noodles', 160, 'Thin stir-fried noodles, full of flavour.'],
        ['Chilli Garlic Noodles', 160, 'Spicy noodles with garlic and chilli.'],
        ['Veg Fried Rice', 140, 'Rice tossed with veggies and mild sauces.'],
        ['Veg Paneer Fried Rice', 180, 'Fried rice with veggies and soft paneer.'],
        ['Schezwan Fried Rice', 160, 'Spicy fried rice with veggies and schezwan sauce.'],
        ['Veg Mushroom Corn Rice', 170, 'Rice tossed with mushrooms, corn and vegetables.']
    ] },
    { name: 'Chinese Combos', was: 'Combos', items: [
        ['Chilli Paneer with Noodles', 240, 'Full meal: chilli paneer with Hakka noodles.'],
        ['Chilli Paneer with Fried Rice', 240, 'Full meal: chilli paneer with veg fried rice.'],
        ['Veg Manchurian with Noodles', 220, 'Full meal: veg Manchurian with Hakka noodles.'],
        ['Veg Manchurian with Fried Rice', 220, 'Full meal: veg Manchurian with veg fried rice.']
    ] },
    { name: 'Breakfast & Parathas', was: 'Breakgast', items: [
        ['Bread Butter Jam', 45],
        ['Poha', 70, 'Flattened rice with mustard seeds, curry leaves, green chilli and onions.'],
        ['Aloo Paratha with Curd', 95, 'Stuffed with spiced potato and fresh coriander.'],
        ['Onion Paratha with Curd', 100, 'Stuffed with onion and cooked on a hot tawa.'],
        ['Mix Veg Paratha with Curd', 110, 'Stuffed with mixed vegetables.'],
        ['Paneer Paratha with Curd', 125, 'Stuffed with paneer and served hot.']
    ] },
    { name: 'Healthy & High-Protein', items: [
        ['Healthy Butter Khichdi', 160],
        ['Dalia (Veg Porridge)', 140],
        ['Sprouts Salad', 100],
        ['Paneer Protein Salad', 180],
        ['Greek-Style Veg Salad', 100],
        ['Fresh Fruit Salad', 150]
    ] },
    { name: 'Salad & Papad', items: [
        ['Green Salad', 60],
        ['Boondi Raita', 70],
        ['Plain Curd (Dahi)', 60],
        ['Papad (Roasted / Fried)', 30]
    ] },
    { name: 'Dal & Vegetables', was: 'Main Course', items: [
        ['Dal Tadka', 120, 'Yellow lentils with a tempering of ghee, cumin, garlic and red chilli.'],
        ['Dal Makhani', 160],
        ['Jeera Aloo', 115],
        ['Aloo Gobi', 120, 'Potatoes and cauliflower in an onion-tomato masala.'],
        ['Mix Veg', 130, 'Seasonal veggies cooked in light Indian masala.'],
        ['Sev Tamatar', 125, 'Spicy, tangy tomato curry topped with crunchy sev.'],
        ['Aloo Masala', 120],
        ['Seasonal Sabji', 120],
        ['Matar Paneer', 150, 'Paneer and green peas in masala gravy.'],
        ['Palak Paneer', 180, 'Paneer in a smooth spinach gravy.'],
        ['Kadai Paneer', 170, 'Paneer with capsicum, onion and bold kadhai masala.'],
        ['Paneer Butter Masala', 180, 'Soft paneer in a rich, creamy tomato gravy.'],
        ['Shahi Paneer', 210, 'Royal-style paneer in a creamy, mildly sweet gravy.'],
        ['Paneer Lababdar', 220, 'Thick, spicy paneer curry with a rich tomato base.']
    ] },
    { name: 'Rice, Biryani & Roti', was: 'Rice & Briyani', items: [
        ['Jeera Rice', 110],
        ['Veg Pulao', 135],
        ['Veg Biryani', 160, 'Spicy layered rice with vegetables and biryani masala.'],
        ['Paneer Biryani', 180],
        ['Veg Dum Biryani', 200],
        ['Butter Roti', 20, 'Soft tawa roti topped with butter.'],
        ['Tawa Roti', 15, 'Soft everyday roti cooked on the tawa.']
    ] },
    { name: 'Thali', items: [
        ['Veg Thali', 200, 'Dal, seasonal sabzi, jeera rice, 4 roti, salad, papad.'],
        ['Paneer Thali', 250, 'Dal, paneer sabzi, jeera rice, 4 butter roti, salad, papad & sweet.']
    ] }
];
