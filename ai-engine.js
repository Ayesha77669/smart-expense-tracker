// AI Rule-based Engine for Auto-Categorization & Insights
// Runs locally in the browser to maintain privacy and speed

const CategoryRules = {
    'Food & Dining': [
        'food', 'restaurant', 'burger', 'pizza', 'swiggy', 'zomato', 'uber eats', 
        'cafe', 'coffee', 'starbucks', 'mcdonalds', 'kfc', 'dining', 'lunch', 'dinner'
    ],
    'Transport': [
        'transport', 'uber', 'ola', 'taxi', 'cab', 'bus', 'train', 'flight', 
        'airline', 'fuel', 'petrol', 'diesel', 'metro', 'parking', 'toll'
    ],
    'Shopping': [
        'shop', 'amazon', 'flipkart', 'myntra', 'clothes', 'shoes', 'electronics', 
        'mall', 'grocery', 'supermarket', 'walmart', 'target'
    ],
    'Entertainment': [
        'movie', 'cinema', 'theatre', 'netflix', 'amazon prime', 'spotify', 
        'concert', 'game', 'steam', 'playstation', 'xbox', 'club'
    ],
    'Utilities': [
        'electricity', 'water', 'gas', 'bill', 'internet', 'broadband', 'wifi', 
        'recharge', 'mobile', 'phone', 'utility'
    ],
    'Subscriptions': [
        'netflix', 'spotify', 'prime', 'subscription', 'youtube premium', 'gym', 'membership'
    ]
};

const SmartEngine = {
    autoCategorize(title) {
        if (!title) return 'Other';
        
        const lowerTitle = title.toLowerCase();
        
        for (const [category, keywords] of Object.entries(CategoryRules)) {
            for (const keyword of keywords) {
                // If title contains the exact keyword as a standalone word or part of it
                if (lowerTitle.includes(keyword)) {
                    return category;
                }
            }
        }
        
        return 'Other'; // Fallback
    },

    generateInsights(expenses) {
        if (!expenses || expenses.length === 0) {
            return "Add some expenses to generate AI insights on your spending patterns.";
        }

        const totalAmount = expenses.reduce((sum, exp) => sum + exp.amount, 0);
        
        // Group by category
        const categoryTotals = {};
        expenses.forEach(exp => {
            categoryTotals[exp.category] = (categoryTotals[exp.category] || 0) + exp.amount;
        });

        // Find highest spending category
        let maxCategory = '';
        let maxAmount = 0;
        
        for (const [category, amount] of Object.entries(categoryTotals)) {
            if (amount > maxAmount) {
                maxAmount = amount;
                maxCategory = category;
            }
        }

        const percentage = totalAmount > 0 ? Math.round((maxAmount / totalAmount) * 100) : 0;

        // Generate dynamic insight message
        const messages = [
            `You spent <strong>${percentage}%</strong> of your budget on <strong>${maxCategory}</strong>. Consider reviewing this category to save more.`,
            `<strong>${maxCategory}</strong> is your top spending area, making up <strong>${percentage}%</strong> of total expenses.`,
            `Insight: A significant chunk (<strong>${percentage}%</strong>) went towards <strong>${maxCategory}</strong>.`
        ];

        // Pick random message
        const rngIndex = Math.floor(Math.random() * messages.length);
        return messages[rngIndex];
    }
};
