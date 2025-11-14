let cart = [];

document.addEventListener('DOMContentLoaded', async function(){
    await loadInventory();
    loadCart();
    await loadSalesHistory();

    document.getElementById('expense-form').addEventListener('submit', addExpense);
    document.getElementById('checkout-btn').addEventListener('click', checkout);
    document.getElementById('void-btn').addEventListener('click', voidSelected);
    const doneShiftBtn = document.getElementById('done-shift-btn');
    if (doneShiftBtn) {
        doneShiftBtn.addEventListener('click', doneShift);
    }
});

window.logout = ()=>{
    window.location.href='index.html';
};

// --- Inventory ---
async function loadInventory(){
    const inventory = await getAllInventory();
    const tbody = document.querySelector('#inventory-table tbody');
    tbody.innerHTML='';
    inventory.forEach(item=>{
        const cartItem = cart.find(c=>c.id===item.id);
        const qtyInCart = cartItem ? cartItem.qty : 0;
        const rawLeft = item.stock - qtyInCart;
        const stockLeft = rawLeft < 0 ? 0 : rawLeft;
        const isOut = stockLeft <= 0;
        const isLow = stockLeft > 0 && stockLeft <= 5;
        const cardStatusClass = isOut ? ' inventory-card-out' : (isLow ? ' inventory-card-low' : '');
        const stockLabel = isOut ? ' (Out of stock)' : (isLow ? ' (Low stock)' : '');
        const stockClass = isOut ? 'inventory-card-stock text-danger' : (isLow ? 'inventory-card-stock text-warning' : 'inventory-card-stock');
        const buttonHtml = isOut
            ? `<button class="btn btn-secondary btn-sm" disabled>Out of stock</button>`
            : `<button class="btn btn-primary btn-sm" onclick="addToCart(${item.id},'${item.name}',${item.price},'${item.category}')">Add to Cart</button>`;

        const row = `<tr>
            <td>
                <div class="inventory-card${cardStatusClass}">
                    <div class="inventory-card-image">
                        <img src="${item.image||''}" alt="${item.name}">
                    </div>
                    <div class="inventory-card-body">
                        <div class="inventory-card-name">${item.name}</div>
                        <div class="inventory-card-meta">
                            <span class="inventory-card-price">₱${item.price}</span>
                            <span class="${stockClass}">Stock: ${stockLeft}${stockLabel}</span>
                            <span class="inventory-card-category">${item.category}</span>
                        </div>
                    </div>
                    <div class="inventory-card-actions">
                        ${buttonHtml}
                    </div>
                </div>
            </td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
}

// --- Cart ---
async function addToCart(id,name,price,category){
    // Re-check inventory from DB to avoid overselling
    const inventory = await getAllInventory();
    const invItem = inventory.find(i=>i.id===id);
    if(!invItem) return alert('Item not found in inventory.');

    const existing = cart.find(c=>c.id===id);
    const qtyInCart = existing ? existing.qty : 0;
    const stockLeft = invItem.stock - qtyInCart;
    if(stockLeft <= 0){
        return alert('Cannot add. Item is out of stock.');
    }

    if(existing) existing.qty++;
    else cart.push({id,name,price,category,qty:1});

    loadCart();
    await loadInventory();
    alert('Success added');
}

function loadCart(){
    const tbody = document.querySelector('#cart-table tbody');
    tbody.innerHTML='';
    cart.forEach((c,i)=>{
        const row = `<tr>
            <td>${c.name}</td>
            <td>${c.price}</td>
            <td>${c.qty}</td>
            <td>${(c.price*c.qty).toFixed(2)}</td>
            <td><button class="btn btn-sm btn-danger" onclick="removeFromCart(${i})">Remove</button></td>
        </tr>`;
        tbody.insertAdjacentHTML('beforeend', row);
    });
    const total = cart.reduce((sum,c)=>sum+c.price*c.qty,0);
    document.getElementById('cart-total').textContent = total.toFixed(2);
}

function removeFromCart(index){
    cart.splice(index,1);
    loadCart();
    loadInventory();
}

function voidSelected(){
    if(confirm('Void current cart?')){
        cart=[];
        loadCart();
        loadInventory();
    }
}

// --- Checkout ---
async function checkout(){
    if(cart.length===0) return alert('Cart is empty');

    // Verify inventory has enough stock for each cart item
    const inventory = await getAllInventory();
    for(const c of cart){
        const invItem = inventory.find(i=>i.id===c.id);
        if(!invItem){
            return alert(`Item "${c.name}" no longer exists in inventory.`);
        }
        if(c.qty > invItem.stock){
            return alert(`Cannot checkout. "${c.name}" has only ${invItem.stock} in stock.`);
        }
    }

    const date = new Date().toISOString();
    const total = cart.reduce((sum,c)=>sum+c.price*c.qty,0);
    await addSale({ date, items:cart, total });

    // Apply stock deduction in DB
    for(const c of cart){
        const invItem = inventory.find(i=>i.id===c.id);
        if(invItem){
            invItem.stock -= c.qty;
            await updateInventoryStock(c.id, invItem.stock);
        }
    }

    await addAuditLog({ date, action:'Cashier checked out items'});
    cart=[];
    loadCart();
    await loadInventory();
    await loadSalesHistory();
}

// --- Done Shift ---
async function doneShift(){
    const confirmShift = confirm('Mark this shift as done?');
    if (!confirmShift) return;

    const date = new Date().toISOString();
    await addAuditLog({ date, action:'Cashier finished shift'});
    alert('Shift marked as done and recorded in admin audit logs.');
}

// --- Sales History ---
async function loadSalesHistory(){
    const sales = await getAllSales();
    sales.sort((a,b)=> new Date(b.date) - new Date(a.date));
    const tbody = document.querySelector('#sales-history tbody');
    tbody.innerHTML='';
    sales.forEach(s=>{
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

// --- Expenses ---
async function addExpense(e){
    e.preventDefault();
    const description = document.getElementById('expense-desc').value;
    const cash = parseFloat(document.getElementById('expense-cash').value) || 0;
    const gcash = parseFloat(document.getElementById('expense-gcash').value) || 0;
    const date = new Date().toISOString();
    await addJournalEntry({ type:'expense', date, description, cash, gcash });
    await addAuditLog({ date, action:`Cashier added expense: ${description}` });
    e.target.reset();
}
