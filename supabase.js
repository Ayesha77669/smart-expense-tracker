// Supabase Configuration
// Replace these with your actual Supabase project URL and anon key
const SUPABASE_URL = 'YOUR_SUPABASE_PROJECT_URL';
const SUPABASE_ANON_KEY = 'YOUR_SUPABASE_ANON_KEY';

let supabaseClient = null;

class SupabaseService {
    constructor() {
        this.isConfigured = SUPABASE_URL !== 'YOUR_SUPABASE_PROJECT_URL';
        
        if (this.isConfigured && window.supabase) {
            try {
                supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            } catch (error) {
                console.error("Failed to initialize Supabase:", error);
                this.isConfigured = false;
            }
        }
    }

    getStatus() {
        return this.isConfigured;
    }

    async fetchExpenses() {
        if (!this.isConfigured) return null;
        try {
            const { data, error } = await supabaseClient
                .from('expenses')
                .select('*')
                .order('date', { ascending: false });
            
            if (error) throw error;
            return data;
        } catch (error) {
            console.error('Error fetching expenses from Supabase:', error);
            return null; // Return null to fallback to localStorage
        }
    }

    async addExpense(expenseData) {
        if (!this.isConfigured) return null;
        try {
            const { data, error } = await supabaseClient
                .from('expenses')
                .insert([expenseData])
                .select();
            
            if (error) throw error;
            return data[0];
        } catch (error) {
            console.error('Error adding expense to Supabase:', error);
            return null;
        }
    }

    async deleteExpense(id) {
        if (!this.isConfigured) return false;
        try {
            const { error } = await supabaseClient
                .from('expenses')
                .delete()
                .eq('id', id);
            
            if (error) throw error;
            return true;
        } catch (error) {
            console.error('Error deleting expense from Supabase:', error);
            return false;
        }
    }
}

// Export a singleton instance
const supabaseDb = new SupabaseService();
