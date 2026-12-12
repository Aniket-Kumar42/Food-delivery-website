-- ============================================================================
-- CraveSphere Food Delivery System - Seed Data
-- ============================================================================

USE food_delivery_db;

INSERT INTO menu_items
    (name, description, category, price, is_veg, rating, prep_time_mins, spice_level, calories, image_url, is_featured, is_available)
VALUES
    (
        'Royal Hyderabadi Dum Biryani',
        'Slow-cooked saffron basmati rice sealed in a copper handi with aromatic spices, caramelized onions, mint, and cooling cucumber raita.',
        'Indian Royal',
        349.00,
        FALSE,
        4.9,
        25,
        'Spicy',
        680,
        'assets/images/hyderabadi-biryani.jpg',
        TRUE,
        TRUE
    ),
    (
        'Smoked Butter Chicken Bowl',
        'Char-grilled tandoori chicken simmered in velvety tomato-butter makhani gravy, served with blistered garlic naan and jeera rice.',
        'Indian Royal',
        329.00,
        FALSE,
        4.8,
        22,
        'Mild',
        640,
        'assets/images/butter-chicken-bowl.jpg',
        TRUE,
        TRUE
    ),
    (
        'Tandoori Paneer Tikka Platter',
        'Cottage cheese cubes marinated in hung curd and Kashmiri spices, flame-charred with bell peppers and served with fresh mint chutney.',
        'Indian Royal',
        279.00,
        TRUE,
        4.7,
        18,
        'Medium',
        490,
        'assets/images/paneer-tikka-platter.jpg',
        FALSE,
        TRUE
    ),
    (
        'Truffle Double Smash Burger',
        'Two crisp-edged smashed patties layered with aged cheddar, caramelized onions, black truffle aioli, brioche bun, and shoestring fries.',
        'Artisanal Burgers',
        299.00,
        FALSE,
        4.9,
        16,
        'Mild',
        720,
        'assets/images/truffle-smash-burger.jpg',
        TRUE,
        TRUE
    ),
    (
        'Nashville Crispy Chicken Burger',
        'Buttermilk-brined crunchy fried chicken fillet tossed in smoky cayenne glaze with house slaw, crinkle pickles, and chipotle mayo.',
        'Artisanal Burgers',
        269.00,
        FALSE,
        4.7,
        17,
        'Spicy',
        650,
        'assets/images/crispy-chicken-burger.jpg',
        FALSE,
        TRUE
    ),
    (
        'Wood-Fired Neapolitan Margherita',
        '72-hour fermented sourdough crust blistered in a 450C stone oven with crushed San Marzano tomatoes, buffalo mozzarella, and fresh basil.',
        'Wood-Fired Pizza',
        349.00,
        TRUE,
        4.9,
        18,
        'Mild',
        610,
        'assets/images/margherita-neapolitan.jpg',
        TRUE,
        TRUE
    ),
    (
        'Pepperoni & Jalapeno Fiesta Pizza',
        'Hand-stretched artisan crust topped with crispy cupped pepperoni, pickled jalapenos, aged mozzarella, and oregano chili oil.',
        'Wood-Fired Pizza',
        419.00,
        FALSE,
        4.8,
        20,
        'Spicy',
        760,
        'assets/images/pepperoni-fiesta-pizza.jpg',
        FALSE,
        TRUE
    ),
    (
        'Wok-Tossed Pad Thai Noodles',
        'Flat rice noodles tossed over high flame in tamarind-palm glaze with crisp bean sprouts, crushed roasted peanuts, and fresh lime.',
        'Asian Bowls',
        289.00,
        TRUE,
        4.7,
        16,
        'Medium',
        510,
        'assets/images/pad-thai-noodles.jpg',
        TRUE,
        TRUE
    ),
    (
        'Belgian Molten Lava Cake',
        'Warm 70% dark Belgian chocolate cake with a molten fudge center, served alongside Madagascar vanilla bean gelato and fresh berries.',
        'Desserts & Shakes',
        219.00,
        TRUE,
        4.9,
        14,
        'Sweet',
        480,
        'assets/images/chocolate-lava-cake.jpg',
        TRUE,
        TRUE
    );
