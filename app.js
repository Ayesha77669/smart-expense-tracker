// Main Application Controller

class SmartLedgerApp {
    constructor() {
        this.expenses = [];
        this.currencySymbols = { 'INR': '₹', 'USD': '$', 'EUR': '€' };
        this.currentCurrency = 'INR';
        this.chartInstance = null;

        // Determine if we should use Local Storage or Supabase
        this.dbConfigured = supabaseDb.getStatus();
        
        this.initializeUI();
        this.setupEventListeners();
        this.loadData();
    }

    initializeUI() {
        // Update connection status UI
        const connIndicator = document.getElementById('connectionIndicator');
        const connText = document.getElementById('connectionText');
        const connDot = document.getElementById('connectionDot');

        if (this.dbConfigured) {
            connIndicator.classList.add('border-emerald-500/20', 'text-emerald-400', 'bg-emerald-500/5');
            connDot.classList.add('bg-emerald-400', 'animate-pulse');
            connText.textContent = 'Cloud Sync Active';
        } else {
            connIndicator.classList.add('border-amber-500/20', 'text-amber-400', 'bg-amber-500/5');
            connDot.classList.add('bg-amber-400');
            connText.textContent = 'Local Storage Only';
        }

        // Set default date to today
        document.getElementById('expDate').valueAsDate = new Date();
    }

    setupEventListeners() {
        // Form Submission
        const form = document.getElementById('expenseForm');
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            this.handleExpenseSubmit();
        });

        // Ctrl + Enter shortcut
        form.addEventListener('keydown', (e) => {
            if (e.ctrlKey && e.key === 'Enter') {
                if (form.checkValidity()) {
                    this.handleExpenseSubmit();
                } else {
                    form.reportValidity();
                }
            }
        });

        // Delete Event Delegation
        document.getElementById('expenseTableBody').addEventListener('click', (e) => {
            const deleteBtn = e.target.closest('.delete-btn');
            if (deleteBtn) {
                const id = deleteBtn.dataset.id;
                this.deleteExpense(id);
            }
        });

        // Filters
        document.getElementById('filterCategory').addEventListener('change', () => this.renderChart());
        document.getElementById('filterMonth').addEventListener('change', () => this.renderChart());
        
        // Auto-categorize trigger on title blur
        document.getElementById('expTitle').addEventListener('blur', (e) => {
            const title = e.target.value;
            const categorySelect = document.getElementById('expCategory');
            if (title && categorySelect.value === 'Auto') {
                const predicted = SmartEngine.autoCategorize(title);
                this.showToast(`Auto-categorized as ${predicted}`, 'info');
                // We keep it visually as 'Auto' to let the user know AI is doing the work,
                // but we will use the prediction on save. Alternatively, we can select it visually:
                // Array.from(categorySelect.options).forEach(opt => {
                //     if (opt.value === predicted) categorySelect.value = predicted;
                // });
            }
        });
    }

    async loadData() {
        let data = null;
        
        // Try to fetch from Supabase if configured
        if (this.dbConfigured) {
            data = await supabaseDb.fetchExpenses();
        }

        // Fallback to LocalStorage
        if (!data) {
            const localData = localStorage.getItem('smartledger_expenses');
            data = localData ? JSON.parse(localData) : [];
        }

        this.expenses = data;
        
        this.updateMonthFilterOptions();
        this.renderAll();
    }

    async handleExpenseSubmit() {
        const titleInput = document.getElementById('expTitle');
        const amountInput = document.getElementById('expAmount');
        const dateInput = document.getElementById('expDate');
        const categoryInput = document.getElementById('expCategory');
        const currencyInput = document.getElementById('expCurrency');

        this.currentCurrency = currencyInput.value;

        // Apply AI Category prediction if Auto is selected
        let finalCategory = categoryInput.value;
        if (finalCategory === 'Auto') {
            finalCategory = SmartEngine.autoCategorize(titleInput.value);
        }

        const newExpense = {
            id: 'local_' + Date.now().toString() + Math.random().toString(36).substr(2, 9),
            title: titleInput.value,
            amount: parseFloat(amountInput.value),
            category: finalCategory,
            date: dateInput.value,
            created_at: new Date().toISOString()
        };

        // UI Optimistic UI Update
        this.expenses.unshift(newExpense);
        this.renderAll();
        
        // Save to DB
        let savedSuccessfully = false;
        if (this.dbConfigured) {
            // Remove local ID, let Supabase generate UUID
            const { id, ...dbExpense } = newExpense;
            const savedExpense = await supabaseDb.addExpense(dbExpense);
            if (savedExpense) {
                // Replace local optimistic item with real DB item
                this.expenses[0] = savedExpense;
                savedSuccessfully = true;
            }
        }
        
        // Always save to localStorage as backup
        this.saveToLocalStorage();

        if (savedSuccessfully) {
            this.showToast('Expense saved to Cloud!', 'success');
        } else {
            this.showToast('Expense saved locally.', 'success');
        }

        // Reset form
        titleInput.value = '';
        amountInput.value = '';
        categoryInput.value = 'Auto';
        // keep date as is (often multiple expenses on same date)
        titleInput.focus();
    }

    async deleteExpense(id) {
        // Optimistic delete
        this.expenses = this.expenses.filter(e => e.id !== id);
        this.renderAll();

        let targetId = id;
        
        if (this.dbConfigured && !id.toString().startsWith('local_')) {
            const success = await supabaseDb.deleteExpense(id);
            if (!success) {
                this.showToast('Failed to delete from Cloud', 'error');
                // Revert load data
                this.loadData();
                return;
            }
        }
        
        this.saveToLocalStorage();
        this.showToast('Expense deleted', 'info');
    }

    saveToLocalStorage() {
        localStorage.setItem('smartledger_expenses', JSON.stringify(this.expenses));
    }

    updateMonthFilterOptions() {
        const monthSelect = document.getElementById('filterMonth');
        const months = new Set();
        
        this.expenses.forEach(exp => {
            // Extract YYYY-MM
            const ym = exp.date.substring(0, 7);
            months.add(ym);
        });

        // Keep 'All Time'
        monthSelect.innerHTML = '<option value="All">All Time</option>';
        
        Array.from(months).sort().reverse().forEach(ym => {
            const [year, month] = ym.split('-');
            const dateObj = new Date(year, month - 1);
            const label = dateObj.toLocaleDateString('default', { month: 'short', year: 'numeric' });
            
            monthSelect.innerHTML += `<option value="${ym}">${label}</option>`;
        });
    }

    renderAll() {
        this.renderTotal();
        this.renderTable();
        this.renderChart();
        this.updateInsights();
    }

    renderTotal() {
        const total = this.expenses.reduce((sum, exp) => sum + exp.amount, 0);
        const symbol = this.currencySymbols[this.currentCurrency] || '₹';
        
        // Format with commas, e.g., 10,000.00
        const formatted = total.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        document.getElementById('totalExpensesAmount').textContent = `${symbol}${formatted}`;
    }

    renderTable() {
        const tbody = document.getElementById('expenseTableBody');
        const emptyState = document.getElementById('emptyState');
        const symbol = this.currencySymbols[this.currentCurrency] || '₹';

        tbody.innerHTML = '';

        if (this.expenses.length === 0) {
            emptyState.classList.replace('hidden', 'flex');
        } else {
            emptyState.classList.replace('flex', 'hidden');
            
            // Sort expenses by date descending
            const sorted = [...this.expenses].sort((a, b) => new Date(b.date) - new Date(a.date));

            sorted.slice(0, 50).forEach(exp => { // Limit to 50 for UI performance
                const tr = document.createElement('tr');
                tr.className = 'hover:bg-glassHover transition-colors group';
                
                const formattedDate = new Date(exp.date).toLocaleDateString('default', { day: 'numeric', month: 'short', year: 'numeric' });
                
                tr.innerHTML = `
                    <td class="px-4 py-3 border-transparent">
                        <div class="font-medium text-slate-200">${this.escapeHtml(exp.title)}</div>
                    </td>
                    <td class="px-4 py-3 border-transparent">
                        <span class="inline-flex items-center px-2 py-1 rounded-md text-[10px] font-medium bg-darkBg border border-glassBorder text-slate-300">
                            ${this.escapeHtml(exp.category)}
                        </span>
                    </td>
                    <td class="px-4 py-3 border-transparent text-slate-400 text-sm">${formattedDate}</td>
                    <td class="px-4 py-3 border-transparent text-right font-medium text-white">${symbol}${exp.amount.toFixed(2)}</td>
                    <td class="px-4 py-3 border-transparent text-center">
                        <button class="delete-btn opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-all focus:opacity-100" data-id="${exp.id}" title="Delete expense">
                            <i class="fa-solid fa-trash-can text-sm"></i>
                        </button>
                    </td>
                `;
                tbody.appendChild(tr);
            });
        }
    }

    renderChart() {
        const ctx = document.getElementById('expenseChart');
        if (!ctx) return;

        const categoryFilter = document.getElementById('filterCategory').value;
        const monthFilter = document.getElementById('filterMonth').value;

        // Filter data
        let filteredData = this.expenses;
        
        if (categoryFilter !== 'All') {
            filteredData = filteredData.filter(e => e.category === categoryFilter);
        }
        
        if (monthFilter !== 'All') {
            filteredData = filteredData.filter(e => e.date.startsWith(monthFilter));
        }

        // Aggregate by Category
        const categoryMap = {};
        filteredData.forEach(exp => {
            categoryMap[exp.category] = (categoryMap[exp.category] || 0) + exp.amount;
        });

        const labels = Object.keys(categoryMap);
        const data = Object.values(categoryMap);

        // Chart Theme Colors matching UI
        const colors = [
            'rgba(99, 102, 241, 0.8)', // Indigo
            'rgba(168, 85, 247, 0.8)', // Purple
            'rgba(236, 72, 153, 0.8)', // Pink
            'rgba(14, 165, 233, 0.8)', // Sky
            'rgba(16, 185, 129, 0.8)', // Emerald
            'rgba(245, 158, 11, 0.8)'  // Amber
        ];

        if (this.chartInstance) {
            this.chartInstance.destroy();
        }

        this.chartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: labels.length > 0 ? labels : ['No Data'],
                datasets: [{
                    data: data.length > 0 ? data : [1],
                    backgroundColor: data.length > 0 ? colors : ['rgba(255, 255, 255, 0.05)'],
                    borderWidth: 0,
                    hoverOffset: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '75%',
                plugins: {
                    legend: {
                        position: 'right',
                        labels: {
                            color: '#94a3b8',
                            font: { family: "'Inter', sans-serif", size: 11 },
                            padding: 15,
                            usePointStyle: true,
                            pointStyle: 'circle'
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        titleColor: '#fff',
                        bodyColor: '#cbd5e1',
                        borderColor: 'rgba(255,255,255,0.1)',
                        borderWidth: 1,
                        padding: 12,
                        cornerRadius: 8,
                        callbacks: {
                            label: (context) => {
                                if (data.length === 0) return ' No data for selected period';
                                const symbol = this.currencySymbols[this.currentCurrency] || '₹';
                                return ` ${context.label}: ${symbol}${context.raw.toFixed(2)}`;
                            }
                        }
                    }
                }
            }
        });
    }

    updateInsights() {
        const insightEl = document.getElementById('aiInsightText');
        insightEl.innerHTML = SmartEngine.generateInsights(this.expenses);
    }

    showToast(message, type = 'info') {
        const container = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        
        let icon = 'fa-circle-info';
        let bgClass = 'bg-slate-800 border-slate-700 text-white';
        
        if (type === 'success') {
            icon = 'fa-check-circle text-emerald-400';
            bgClass = 'bg-emerald-950/80 border-emerald-800/50 text-emerald-50';
        } else if (type === 'error') {
            icon = 'fa-circle-exclamation text-rose-400';
            bgClass = 'bg-rose-950/80 border-rose-800/50 text-rose-50';
        }

        toast.className = `flex items-center gap-3 px-4 py-3 rounded-xl border shadow-lg backdrop-blur-md toast-enter font-medium text-sm ${bgClass}`;
        toast.innerHTML = `<i class="fa-solid ${icon}"></i> <span>${this.escapeHtml(message)}</span>`;
        
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.replace('toast-enter', 'toast-exit');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    escapeHtml(unsafe) {
        return (unsafe || '').toString()
             .replace(/&/g, "&amp;")
             .replace(/</g, "&lt;")
             .replace(/>/g, "&gt;")
             .replace(/"/g, "&quot;")
             .replace(/'/g, "&#039;");
    }
}

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    window.app = new SmartLedgerApp();
});
