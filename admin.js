let editingItemId = null;

document.addEventListener('DOMContentLoaded', async function() {
    await loadDashboard();
    await loadInventory();
    await loadSalesJournal();
    await loadExpenseJournal();
    await loadGeneralJournal();
    await loadAuditLogs();
    await loadBackupSales();

    document.getElementById('item-form').addEventListener('submit', saveItem);
    document.getElementById('item-image').addEventListener('change', function(e) {
        const file = e.target.files[0];
        if(file){
            const reader = new FileReader();
            reader.onload = () => {
                document.getElementById('image-preview').src = reader.result;
                document.getElementById('image-preview').style.display = 'block';
            };
            reader.readAsDataURL(file);
        } else {
            document.getElementById('image-preview').style.display = 'none';
        }
    });

    document.getElementById('sales-month').addEventListener('change', loadSalesJournal);
});

window.logout = () => {
    window.location.href = 'index.html';
};

window.showItemModal = showItemModal;

function showItemModal(item=null){
    const modal = new bootstrap.Modal(document.getElementById('itemModal'));
    const form = document.getElementById('item-form');
    form.reset();

    if(item){
        editingItemId = item.id;
        document.getElementById('itemModalLabel').textContent = 'Edit Item';
        document.getElementById('item-name').value = item.name;
        document.getElementById('item-price').value = item.price;
        document.getElementById('item-stock').value = item.stock;
        document.getElementById('item-category').value = item.category;
        if(item.image){
            document.getElementById('image-preview').src = item.image;
            document.getElementById('image-preview').style.display = 'block';
        } else {
            document.getElementById('image-preview').style.display = 'none';
        }
    } else {
        editingItemId = null;
        document.getElementById('itemModalLabel').textContent = 'Add Item';
        document.getElementById('image-preview').style.display = 'none';
    }
    modal.show();
}

async function saveItem(e){
    e.preventDefault();
    const name = document.getElementById('item-name').value;
    const price = parseFloat(document.getElementById('item-price').value);
    const stock = parseInt(document.getElementById('item-stock').value);
    const category = document.getElementById('item-category').value;

    const imageFile = document.getElementById('item-image').files[0];
    let image = '';
    if(imageFile){
        image = await new Promise(resolve => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.readAsDataURL(imageFile);
        });
    }

    if(editingItemId){
        const inventory = await getAllInventory();
        const item = inventory.find(i => i.id === editingItemId);
        item.name = name; item.price = price; item.stock = stock; item.category = category;
        if(image) item.image = image;
        await putInventoryItem(item);
        await addAuditLog({ date: new Date().toISOString(), action: `Admin edited item: ${name}` });
    } else {
        await addInventoryItem({ name, price, stock, category, image });
        await addAuditLog({ date: new Date().toISOString(), action: `Admin added item: ${name}` });
    }

    bootstrap.Modal.getInstance(document.getElementById('itemModal')).hide();
    await loadInventory();
    await loadDashboard();
}

async function editItem(id){
    const inventory = await getAllInventory();
    const item = inventory.find(i => i.id===id);
    if(item) showItemModal(item);
}

async function deleteItem(id){
    if(confirm('Are you sure you want to delete this item?')){
        await deleteInventoryItem(id);
        await addAuditLog({ date: new Date().toISOString(), action: `Admin deleted item with ID: ${id}` });
        await loadInventory();
        await loadDashboard();
    }
}

// --- Load Functions ---
async function loadInventory(){
    const inventory = await getAllInventory();
    const tbody = document.querySelector('#inventory-table tbody');
    tbody.innerHTML = '';
    inventory.forEach(item=>{
        const isOut = item.stock <= 0;
        const isLow = item.stock > 0 && item.stock <= 5;
        const rowClass = isOut ? 'table-danger' : (isLow ? 'table-warning' : '');
        const stockLabel = isOut ? ' (Out of stock)' : (isLow ? ' (Low stock)' : '');
        const row = `<tr class="${rowClass}">
            <td>${item.name}</td>
            <td>${item.price}</td>
            <td>${item.stock}${stockLabel}</td>
            <td>${item.category}</td>
            <td class="text-end">
                <button class="btn btn-sm btn-primary me-1" onclick="editItem(${item.id})">Edit</button>
                <button class="btn btn-sm btn-danger" onclick="deleteItem(${item.id})">Delete</button>
            </td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

async function loadDashboard(){
    const inventory = await getAllInventory();
    const sales = await getAllSales();
    const journals = await getAllJournals();
    const expenses = journals.filter(j=>j.type==='expense');

    document.getElementById('total-items').textContent = inventory.length;
    const totalGross = sales.reduce((sum,s)=>sum+s.total,0);
    const totalExpense = expenses.reduce((sum,e)=>sum+e.cash+e.gcash,0);

    const lowStockCount = inventory.filter(i=>i.stock>0 && i.stock<=5).length;
    const outStockCount = inventory.filter(i=>i.stock<=0).length;

    document.getElementById('total-gross').textContent = totalGross.toFixed(2);
    document.getElementById('total-net').textContent = (totalGross-totalExpense).toFixed(2);
    const totalExpenseEl = document.getElementById('total-expense');
    if(totalExpenseEl) totalExpenseEl.textContent = totalExpense.toFixed(2);
    const lowStockEl = document.getElementById('low-stock-count');
    if(lowStockEl) lowStockEl.textContent = lowStockCount;
    const outStockEl = document.getElementById('out-stock-count');
    if(outStockEl) outStockEl.textContent = outStockCount;

    // ----- Revenue vs Expense (This Year) -----
    const currentYear = new Date().getFullYear();
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const monthlyRevenue = new Array(12).fill(0);
    const monthlyExpense = new Array(12).fill(0);

    sales.forEach(s=>{
        const [year,month] = s.date.split('T')[0].split('-');
        if(parseInt(year,10) === currentYear){
            const mIndex = parseInt(month,10) - 1;
            if(mIndex>=0 && mIndex<12){
                monthlyRevenue[mIndex] += s.total;
            }
        }
    });

    expenses.forEach(e=>{
        const [year,month] = e.date.split('T')[0].split('-');
        if(parseInt(year,10) === currentYear){
            const mIndex = parseInt(month,10) - 1;
            if(mIndex>=0 && mIndex<12){
                monthlyExpense[mIndex] += (e.cash + e.gcash);
            }
        }
    });

    const ytdRevenue = monthlyRevenue.reduce((a,b)=>a+b,0);
    const ytdExpense = monthlyExpense.reduce((a,b)=>a+b,0);
    const ytdProfit = ytdRevenue - ytdExpense;
    const margin = ytdRevenue > 0 ? (ytdProfit / ytdRevenue) * 100 : 0;

    const revEl = document.getElementById('ytd-revenue');
    if(revEl) revEl.textContent = ytdRevenue.toFixed(2);
    const expEl = document.getElementById('ytd-expense');
    if(expEl) expEl.textContent = ytdExpense.toFixed(2);
    const profEl = document.getElementById('ytd-profit');
    if(profEl) profEl.textContent = ytdProfit.toFixed(2);
    const marginEl = document.getElementById('ytd-margin');
    if(marginEl) marginEl.textContent = `${margin.toFixed(1)}%`;

    const chartCanvas = document.getElementById('revenue-expense-chart');
    if(chartCanvas && window.Chart){
        if(window.revenueExpenseChart){
            window.revenueExpenseChart.destroy();
        }
        window.revenueExpenseChart = new Chart(chartCanvas, {
            type: 'bar',
            data: {
                labels: months,
                datasets: [
                    {
                        label: 'Revenue',
                        data: monthlyRevenue,
                        backgroundColor: 'rgba(59, 130, 246, 0.7)',
                        borderRadius: 4,
                    },
                    {
                        label: 'Expenses',
                        data: monthlyExpense,
                        backgroundColor: 'rgba(239, 68, 68, 0.7)',
                        borderRadius: 4,
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: true,
                        labels: {
                            font: { size: 10 }
                        }
                    }
                },
                scales: {
                    x: {
                        ticks: { font: { size: 10 } }
                    },
                    y: {
                        ticks: {
                            font: { size: 10 },
                            callback: value => `₱${value}`
                        }
                    }
                }
            }
        });
    }

    // ----- Top Selling Items (all-time) -----
    const topSellingMap = {};
    sales.forEach(s=>{
        s.items.forEach(i=>{
            const key = i.id || `${i.name}-${i.category}`;
            if(!topSellingMap[key]){
                topSellingMap[key] = { id: i.id, name: i.name, category: i.category, qty: 0, gross: 0 };
            }
            topSellingMap[key].qty += i.qty;
            topSellingMap[key].gross += i.price * i.qty;
        });
    });

    const topSelling = Object.values(topSellingMap)
        .sort((a,b)=>b.qty - a.qty)
        .slice(0, 10);

    const topTableBody = document.querySelector('#top-selling-table tbody');
    if(topTableBody){
        topTableBody.innerHTML = '';
        topSelling.forEach(item=>{
            const row = `<tr>
                <td>${item.name}</td>
                <td>${item.qty}</td>
                <td>${item.gross.toFixed(2)}</td>
                <td>${item.category}</td>
            </tr>`;
            topTableBody.insertAdjacentHTML('beforeend', row);
        });
    }
}

async function loadSalesJournal(){
    const month = document.getElementById('sales-month').value;
    const sales = await getAllSales();
    const tbody = document.querySelector('#sales-journal-table tbody');
    tbody.innerHTML = '';
    const currentYear = new Date().getFullYear();
    const monthlySales = {};
    sales.forEach(s=>{
        const date = s.date.split('T')[0];
        if(date.startsWith(`${currentYear}-${month}`)){
            if(!monthlySales[date]) monthlySales[date] = { table:0, food:0, drinks:0, gross:0 };
            s.items.forEach(i=>{
                monthlySales[date].gross += i.price*i.qty;
                if(i.category==='table') monthlySales[date].table+=i.price*i.qty;
                else if(i.category==='food') monthlySales[date].food+=i.price*i.qty;
                else if(i.category==='drinks') monthlySales[date].drinks+=i.price*i.qty;
            });
        }
    });
    const sortedDates = Object.keys(monthlySales).sort((a,b)=> new Date(b) - new Date(a));
    sortedDates.forEach(date=>{
        const row = `<tr>
            <td>${date}</td>
            <td>${monthlySales[date].table.toFixed(2)}</td>
            <td>${(monthlySales[date].food+monthlySales[date].drinks).toFixed(2)}</td>
            <td>${monthlySales[date].gross.toFixed(2)}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const totalMonthly = Object.values(monthlySales).reduce((sum,d)=>sum+d.gross,0);
    document.getElementById('monthly-gross').textContent = totalMonthly.toFixed(2);
}

async function loadExpenseJournal(){
    const journals = await getAllJournals();
    const expenses = journals
        .filter(j=>j.type==='expense')
        .sort((a,b)=> new Date(b.date) - new Date(a.date));
    const tbody = document.querySelector('#expense-journal-table tbody');
    tbody.innerHTML = '';
    expenses.forEach(e=>{
        const row = `<tr>
            <td>${e.date}</td>
            <td>${e.description}</td>
            <td>${e.cash}</td>
            <td>${e.gcash}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const totalExpenses = expenses.reduce((sum,e)=>sum+e.cash+e.gcash,0);
    document.getElementById('monthly-expenses').textContent = totalExpenses.toFixed(2);
}

async function loadGeneralJournal(){
    const sales = await getAllSales();
    const journals = await getAllJournals();
    const expenses = journals.filter(j=>j.type==='expense');
    const currentYear = new Date().getFullYear();
    const yearly = {};
    sales.forEach(s=>{
        const dateParts = s.date.split('-');
        if(dateParts[0]==currentYear){
            const month = dateParts[1];
            if(!yearly[month]) yearly[month]={gross:0, expenses:0};
            yearly[month].gross += s.total;
        }
    });
    expenses.forEach(e=>{
        const dateParts = e.date.split('-');
        if(dateParts[0]==currentYear){
            const month = dateParts[1];
            if(yearly[month]) yearly[month].expenses+=e.cash+e.gcash;
        }
    });
    const tbody = document.querySelector('#general-journal-table tbody');
    tbody.innerHTML='';
    const months = Object.keys(yearly).sort((a,b)=> b.localeCompare(a));
    months.forEach(month=>{
        const net = yearly[month].gross-yearly[month].expenses;
        const row = `<tr>
            <td>${month}</td>
            <td>${yearly[month].gross.toFixed(2)}</td>
            <td>${yearly[month].expenses.toFixed(2)}</td>
            <td>${net.toFixed(2)}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const annualNet = Object.values(yearly).reduce((sum,m)=>sum+(m.gross-m.expenses),0);
    document.getElementById('annual-net').textContent = annualNet.toFixed(2);
}

async function loadAuditLogs(){
    const logs = await getAllAuditLogs();
    // sort by date descending so newest logs appear first
    logs.sort((a, b) => new Date(b.date) - new Date(a.date));
    const tbody = document.querySelector('#audit-logs-table tbody');
    tbody.innerHTML='';
    logs.forEach(log=>{
        const row = `<tr>
            <td>${log.date}</td>
            <td>${log.action}</td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

async function loadBackupSales(){
    const sales = await getAllSales();
    const tbody = document.querySelector('#backup-sales-table tbody');
    tbody.innerHTML='';
    const sortedSales = [...sales].sort((a,b)=> new Date(b.date) - new Date(a.date));
    sortedSales.forEach(s=>{
        s.items.forEach(i=>{
            const row = `<tr>
                <td>${i.name}</td>
                <td>${i.price}</td>
                <td>${i.qty}</td>
                <td>${i.category}</td>
                <td>${s.date}</td>
            </tr>`;
            tbody.insertAdjacentHTML('beforeend', row);
        });
    });
}
