import supabase from './supabase.js'

// --- Configuration & State ---
const ADMINS = [
    { username: 'admin1', password: '123', name: 'Admin One', avatar: 'A1' },
    { username: 'admin2', password: '456', name: 'Admin Two', avatar: 'A2' }
];

let currentAdmin = null;
let orders = [];
let messages = [];
let currentFilter = 'all';
let currentUsmaFilter = 'all';
let chatSubscription = null;
let unreadCount = 0;
let editingOrderId = null;
let mediaRecorder = null;
let audioChunks = [];
let isRecording = false;
let recordingInterval = null;
let recordingDuration = 0;

// DOM Elements
const loginScreen = document.getElementById('login-screen');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const orderForm = document.getElementById('order-form');
const ordersList = document.getElementById('orders-list');
const emptyState = document.getElementById('empty-state');
const usmaOrdersList = document.getElementById('usma-orders-list');
const usmaEmptyState = document.getElementById('usma-empty-state');
const logoutBtn = document.getElementById('logout-btn');

// Chat Elements
const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const chatBadge = document.getElementById('chat-badge');

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    setupEventListeners();
});

function setupEventListeners() {
    loginForm.addEventListener('submit', handleLogin);
    logoutBtn.addEventListener('click', handleLogout);

    const voiceBtn = document.getElementById('voice-record-btn');
    if (voiceBtn) {
        voiceBtn.addEventListener('click', toggleRecording);
    }

    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const tab = item.getAttribute('data-tab');
            showTab(tab);
        });
    });

    // Classic filters
    document.querySelectorAll('#orders-tab .filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('#orders-tab .filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.getAttribute('data-filter');
            renderOrders();
        });
    });

    // USMA filters
    document.querySelectorAll('#usma-orders-tab .filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('#usma-orders-tab .filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentUsmaFilter = btn.getAttribute('data-filter');
            renderOrders();
        });
    });

    // Form Category Selector toggle
    const categoryOptions = document.querySelectorAll('.category-option');
    if (categoryOptions.length > 0) {
        categoryOptions.forEach(opt => {
            opt.addEventListener('click', () => {
                categoryOptions.forEach(o => o.classList.remove('active'));
                opt.classList.add('active');
                const radio = opt.querySelector('input[type="radio"]');
                if (radio) {
                    radio.checked = true;
                    updateFormTheme(radio.value);
                }
            });
        });
    }

    // Delivery Type Selector toggle
    const deliveryOptions = document.querySelectorAll('.delivery-option');
    if (deliveryOptions.length > 0) {
        deliveryOptions.forEach(opt => {
            opt.addEventListener('click', () => {
                deliveryOptions.forEach(o => o.classList.remove('active'));
                opt.classList.add('active');
                const radio = opt.querySelector('input[type="radio"]');
                if (radio) {
                    radio.checked = true;
                }
            });
        });
    }

    orderForm.addEventListener('submit', handleAddOrder);
    orderForm.addEventListener('reset', () => {
        resetFormState();
        setTimeout(() => {
            document.querySelectorAll('.delivery-option').forEach(o => o.classList.remove('active'));
            document.querySelector('.delivery-option[data-delivery="home"]').classList.add('active');
            document.querySelector('input[name="delivery-type"][value="home"]').checked = true;
            
            document.querySelectorAll('.category-option').forEach(o => o.classList.remove('active'));
            document.querySelector('.category-option[data-category="classic"]').classList.add('active');
            document.querySelector('input[name="order-category"][value="classic"]').checked = true;
            
            updateFormTheme('classic');
        }, 10);
    });
    chatForm.addEventListener('submit', handleSendMessage);

    document.getElementById('order-search').addEventListener('input', (e) => {
        renderOrders(e.target.value.toLowerCase());
    });

    // Mobile Menu
    const menuToggle = document.getElementById('menu-toggle');
    const closeSidebar = document.getElementById('close-sidebar');
    const sidebar = document.getElementById('sidebar');

    if (menuToggle) menuToggle.addEventListener('click', () => sidebar.classList.add('open'));
    if (closeSidebar) closeSidebar.addEventListener('click', () => sidebar.classList.remove('open'));
}

// --- Auth Functions ---
function handleLogin(e) {
    e.preventDefault();
    const user = document.getElementById('username').value;
    const pass = document.getElementById('password').value;

    const admin = ADMINS.find(a => a.username === user && a.password === pass);

    if (admin) {
        currentAdmin = admin;
        localStorage.setItem('sys_logged_in', JSON.stringify(admin));
        loginError.style.display = 'none';
        updateAdminUI();
        switchToDashboard();
        fetchOrders();
        fetchMessages();
        setupChatRealtime();
    } else {
        loginError.style.display = 'block';
    }
}

function handleLogout() {
    if (chatSubscription) {
        supabase.removeChannel(chatSubscription);
        chatSubscription = null;
    }
    currentAdmin = null;
    localStorage.removeItem('sys_logged_in');
    loginScreen.classList.add('active');
    dashboard.classList.remove('active');
}

function checkAuth() {
    const savedAdmin = localStorage.getItem('sys_logged_in');
    if (savedAdmin) {
        currentAdmin = JSON.parse(savedAdmin);
        updateAdminUI();
        switchToDashboard();
        fetchOrders();
        fetchMessages();
        setupChatRealtime();
    }
}

function updateAdminUI() {
    if (currentAdmin) {
        document.getElementById('admin-name').textContent = currentAdmin.name;
        document.getElementById('admin-avatar').textContent = currentAdmin.avatar;
    }
}

function switchToDashboard() {
    loginScreen.classList.remove('active');
    dashboard.classList.add('active');
}

// --- Navigation ---
function showTab(tabId) {
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.getAttribute('data-tab') === tabId) item.classList.add('active');
    });

    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.getElementById(`${tabId}-tab`).classList.add('active');

    if (window.innerWidth <= 1024) document.getElementById('sidebar').classList.remove('open');

    const titles = {
        'orders': 'Gestion des Commandes',
        'usma-orders': 'Commandes USMA d\'Alger',
        'add-order': 'Ajouter une Commande',
        'stats': 'Tableau de Bord',
        'chat': 'Chat Inter-Admin'
    };
    document.getElementById('page-title').textContent = titles[tabId];

    if (tabId === 'chat') {
        unreadCount = 0;
        chatBadge.classList.add('hidden');
        chatBadge.textContent = '';
        setTimeout(() => {
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }, 100);
    }
}

// --- Supabase Operations ---
async function fetchOrders() {
    const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error fetching orders:', error);
        showToast('Erreur lors du chargement des données', true);
        return;
    }

    orders = data;
    renderOrders();
    updateStats();
}

async function handleAddOrder(e) {
    e.preventDefault();

    const selectedCategory = document.querySelector('input[name="order-category"]:checked')?.value || 'classic';
    const selectedDeliveryType = document.querySelector('input[name="delivery-type"]:checked')?.value || 'home';
    let productName = document.getElementById('product-name').value;
    if (selectedCategory === 'usma') {
        productName = `[USMA] ${productName}`;
    }

    const orderData = {
        client_name: document.getElementById('client-name').value,
        phone: document.getElementById('client-phone').value,
        product: productName,
        price: parseFloat(document.getElementById('order-price').value),
        TAILLE: document.getElementById('order-size').value,
        delivery_location: document.getElementById('delivery-location').value,
        "LIVRAISON TYPE": selectedDeliveryType,
        note: document.getElementById('order-note').value,
        admin_user: currentAdmin.username
    };

    let result;
    if (editingOrderId) {
        result = await supabase
            .from('orders')
            .update(orderData)
            .eq('id', editingOrderId)
            .select();
    } else {
        orderData.status = 'pending';
        result = await supabase
            .from('orders')
            .insert([orderData])
            .select();
    }

    const { data, error } = result;

    if (error) {
        console.error('Error saving order:', error);
        showToast('Erreur lors de l\'enregistrement', true);
        return;
    }

    if (editingOrderId) {
        showToast('Commande modifiée avec succès !');
        resetFormState();
    } else {
        showToast('Commande enregistrée dans Supabase !');
    }

    orderForm.reset();
    
    // Reset selections after reset
    document.querySelectorAll('.delivery-option').forEach(o => o.classList.remove('active'));
    document.querySelector('.delivery-option[data-delivery="home"]').classList.add('active');
    document.querySelector('input[name="delivery-type"][value="home"]').checked = true;
    
    document.querySelectorAll('.category-option').forEach(o => o.classList.remove('active'));
    document.querySelector('.category-option[data-category="classic"]').classList.add('active');
    document.querySelector('input[name="order-category"][value="classic"]').checked = true;
    
    updateFormTheme('classic');
    showTab(selectedCategory === 'usma' ? 'usma-orders' : 'orders');
    fetchOrders(); // Recharger la liste
}

function startEditOrder(id) {
    const order = orders.find(o => o.id === id);
    if (!order) return;

    editingOrderId = id;

    // Remplir le formulaire
    document.getElementById('client-name').value = order.client_name;
    document.getElementById('client-phone').value = order.phone;
    
    let displayName = order.product;
    let category = 'classic';
    if (displayName.startsWith('[USMA] ')) {
        displayName = displayName.replace('[USMA] ', '');
        category = 'usma';
    } else if (displayName.startsWith('[USMA]')) {
        displayName = displayName.replace('[USMA]', '');
        category = 'usma';
    }
    
    document.getElementById('product-name').value = displayName;
    document.getElementById('order-price').value = order.price;
    document.getElementById('order-size').value = order.TAILLE || '';
    document.getElementById('delivery-location').value = order.delivery_location || '';
    document.getElementById('order-note').value = order.note || '';

    // Cocher le type de livraison
    const deliveryType = order['LIVRAISON TYPE'] || 'home';
    document.querySelectorAll('.delivery-option').forEach(o => {
        if (o.getAttribute('data-delivery') === deliveryType) {
            o.classList.add('active');
            o.querySelector('input[type="radio"]').checked = true;
        } else {
            o.classList.remove('active');
        }
    });

    // Cocher la catégorie
    document.querySelectorAll('.category-option').forEach(o => {
        if (o.getAttribute('data-category') === category) {
            o.classList.add('active');
            o.querySelector('input[type="radio"]').checked = true;
        } else {
            o.classList.remove('active');
        }
    });
    updateFormTheme(category);

    // Mettre à jour les titres
    const formContainer = document.querySelector('.form-container');
    if (formContainer) {
        const title = formContainer.querySelector('h3');
        if (title) title.textContent = 'Modifier la Commande';
        
        const submitBtn = formContainer.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.textContent = 'Enregistrer les Modifications';
    }

    showTab('add-order');
}

function resetFormState() {
    editingOrderId = null;
    const formContainer = document.querySelector('.form-container');
    if (formContainer) {
        const title = formContainer.querySelector('h3');
        if (title) title.textContent = 'Nouvelle Commande';
        
        const submitBtn = formContainer.querySelector('button[type="submit"]');
        if (submitBtn) submitBtn.textContent = 'Enregistrer la Commande';
    }
}

async function toggleOrderStatus(id) {
    const order = orders.find(o => o.id === id);
    if (!order) return;

    const newStatus = order.status === 'pending' ? 'confirmed' : 'pending';

    const { error } = await supabase
        .from('orders')
        .update({ status: newStatus })
        .eq('id', id);

    if (error) {
        showToast('Erreur de mise à jour', true);
        return;
    }

    showToast(`Statut : ${newStatus === 'confirmed' ? 'Confirmée' : 'En attente'}`);
    fetchOrders();
}

async function deleteOrder(id) {
    if (!confirm('Voulez-vous vraiment supprimer cette commande ?')) return;

    const { error } = await supabase
        .from('orders')
        .delete()
        .eq('id', id);

    if (error) {
        showToast('Erreur de suppression', true);
        return;
    }

    showToast('Commande supprimée');
    fetchOrders();
}

// --- UI Rendering ---
function renderOrders(searchQuery = '') {
    const classicOrders = orders.filter(o => !o.product.startsWith('[USMA]'));
    const usmaOrders = orders.filter(o => o.product.startsWith('[USMA]'));

    // Render Classic Orders
    renderOrdersList(classicOrders, 'orders-list', 'empty-state', currentFilter, searchQuery, false);

    // Render USMA Orders
    renderOrdersList(usmaOrders, 'usma-orders-list', 'usma-empty-state', currentUsmaFilter, searchQuery, true);
}

function renderOrdersList(ordersArray, listElementId, emptyElementId, filter, searchQuery, isUsma) {
    const listElement = document.getElementById(listElementId);
    const emptyElement = document.getElementById(emptyElementId);
    if (!listElement) return;

    let filtered = ordersArray;

    if (filter !== 'all') {
        filtered = filtered.filter(o => o.status === filter);
    }

    if (searchQuery) {
        filtered = filtered.filter(o => 
            o.client_name.toLowerCase().includes(searchQuery) || 
            o.product.toLowerCase().includes(searchQuery) ||
            o.phone.includes(searchQuery)
        );
    }

    listElement.innerHTML = '';

    if (filtered.length === 0) {
        emptyElement.classList.remove('hidden');
    } else {
        emptyElement.classList.add('hidden');
        filtered.forEach(order => {
            let displayName = order.product;
            if (displayName.startsWith('[USMA] ')) {
                displayName = displayName.replace('[USMA] ', '');
            } else if (displayName.startsWith('[USMA]')) {
                displayName = displayName.replace('[USMA]', '');
            }

            const tr = document.createElement('tr');
            if (isUsma) {
                tr.classList.add('usma-row');
            }
            tr.innerHTML = `
                <td data-label="Client">
                    <div style="font-weight: 600;">${order.client_name}</div>
                    <div style="font-size: 0.8rem; color: var(--text-muted);">Par ${order.admin_user}</div>
                </td>
                <td data-label="Produit">
                    <div style="font-weight: 600;">${displayName}</div>
                    ${order.note ? `<div style="font-size: 0.8rem; color: var(--text-muted); font-style: italic;">Note: ${order.note}</div>` : ''}
                </td>
                <td data-label="Taille" style="font-weight: 600;">
                    ${order.TAILLE || '-'}
                </td>
                <td data-label="Livraison">
                    <div style="font-size: 0.9rem;">
                        <div style="font-weight: 600;">${order['LIVRAISON TYPE'] === 'home' ? 'À domicile' : 'Bureaux'}</div>
                        <div style="font-size: 0.85rem; font-weight: 600; color: white; margin-top: 4px;">
                            <i class="fas fa-map-marker-alt" style="color: ${isUsma ? '#ef4444' : '#3b82f6'}; margin-right: 4px;"></i>${order.delivery_location || '-'}
                        </div>
                    </div>
                </td>
                <td data-label="Téléphone">${order.phone}</td>
                <td data-label="Prix" style="font-weight: 600;">${order.price.toLocaleString()} DA</td>
                <td data-label="Date">${new Date(order.created_at).toLocaleDateString('fr-FR')}</td>
                <td data-label="Statut">
                    <span class="badge ${order.status} ${isUsma ? 'usma-badge' : ''}">
                        ${order.status === 'pending' ? 'En attente' : 'Confirmée'}
                    </span>
                </td>
                <td data-label="Actions">
                    <div class="action-btns">
                        <button class="action-btn confirm ${isUsma ? 'usma-confirm' : ''}" onclick="toggleOrderStatus(${order.id})" title="Changer Statut">
                            <i class="fas ${order.status === 'pending' ? 'fa-check' : 'fa-undo'}"></i>
                        </button>
                        <button class="action-btn edit ${isUsma ? 'usma-edit' : ''}" onclick="startEditOrder(${order.id})" title="Modifier">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="action-btn delete ${isUsma ? 'usma-delete' : ''}" onclick="deleteOrder(${order.id})" title="Supprimer">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            listElement.appendChild(tr);
        });
    }
}

function updateStats() {
    const classicOrders = orders.filter(o => !o.product.startsWith('[USMA]'));
    const usmaOrders = orders.filter(o => o.product.startsWith('[USMA]'));

    // Classic Stats
    const classicPending = classicOrders.filter(o => o.status === 'pending').length;
    const classicConfirmed = classicOrders.filter(o => o.status === 'confirmed').length;
    const classicRevenue = classicOrders.filter(o => o.status === 'confirmed').reduce((sum, o) => sum + o.price, 0);

    document.getElementById('stat-pending').textContent = classicPending;
    document.getElementById('stat-confirmed').textContent = classicConfirmed;
    document.getElementById('stat-revenue').textContent = `${classicRevenue.toLocaleString()} DA`;

    // USMA Stats
    const usmaPending = usmaOrders.filter(o => o.status === 'pending').length;
    const usmaConfirmed = usmaOrders.filter(o => o.status === 'confirmed').length;
    const usmaRevenue = usmaOrders.filter(o => o.status === 'confirmed').reduce((sum, o) => sum + o.price, 0);

    document.getElementById('stat-usma-pending').textContent = usmaPending;
    document.getElementById('stat-usma-confirmed').textContent = usmaConfirmed;
    document.getElementById('stat-usma-revenue').textContent = `${usmaRevenue.toLocaleString()} DA`;
}

// --- Chat Operations ---
async function fetchMessages() {
    const { data, error } = await supabase
        .from('messages')
        .select('*')
        .order('created_at', { ascending: true });

    if (error) {
        console.error('Erreur de chargement des messages:', error.message, error.details);
        return;
    }

    messages = data;
    renderMessages();
}

function renderMessages() {
    if (messages.length === 0) return;

    chatMessages.innerHTML = '';
    let lastDate = null;

    messages.forEach(msg => {
        const msgDate = new Date(msg.created_at).toLocaleDateString('fr-FR');
        
        // Date separator
        if (msgDate !== lastDate) {
            const separator = document.createElement('div');
            separator.className = 'date-separator';
            separator.innerHTML = `<span>${msgDate === new Date().toLocaleDateString('fr-FR') ? "Aujourd'hui" : msgDate}</span>`;
            chatMessages.appendChild(separator);
            lastDate = msgDate;
        }

        const isSent = msg.sender === currentAdmin.username;
        const div = document.createElement('div');
        div.className = `message ${isSent ? 'sent' : 'received'}`;
        
        const time = new Date(msg.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        
        const isAudio = msg.content && msg.content.startsWith('data:audio/');
        const bubbleContent = isAudio 
            ? `<audio src="${msg.content}" controls controlsList="nodownload"></audio>`
            : msg.content;

        div.innerHTML = `
            <div class="message-info">
                <span>${msg.sender === currentAdmin.username ? 'Moi' : msg.sender}</span>
            </div>
            <div class="message-bubble">
                ${bubbleContent}
            </div>
            <div class="message-info" style="margin-top: 2px;">
                <span>${time}</span>
                ${isSent ? '<i class="fas fa-check-double" style="color: #60a5fa; font-size: 0.6rem;"></i>' : ''}
            </div>
        `;
        chatMessages.appendChild(div);
    });
    
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

async function handleSendMessage(e) {
    e.preventDefault();
    const content = chatInput.value.trim();
    if (!content) return;

    const newMessage = {
        sender: currentAdmin.username,
        content: content
    };

    chatInput.value = '';

    const { error } = await supabase
        .from('messages')
        .insert([newMessage]);

    if (error) {
        console.error('Erreur d\'envoi Supabase:', error.message, error.details);
        showToast('Erreur d\'envoi : ' + error.message, true);
    }
}

async function toggleRecording() {
    const voiceBtn = document.getElementById('voice-record-btn');
    const chatInputEl = document.getElementById('chat-input');
    const recordingStatus = document.getElementById('recording-status');
    const recordingTime = document.getElementById('recording-time');

    if (!isRecording) {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            audioChunks = [];
            mediaRecorder = new MediaRecorder(stream);
            
            mediaRecorder.addEventListener('dataavailable', event => {
                audioChunks.push(event.data);
            });

            mediaRecorder.addEventListener('stop', async () => {
                const audioBlob = new Blob(audioChunks, { type: 'audio/webm' });
                
                const reader = new FileReader();
                reader.readAsDataURL(audioBlob);
                reader.onloadend = async () => {
                    const base64Audio = reader.result;
                    
                    const newMessage = {
                        sender: currentAdmin.username,
                        content: base64Audio
                    };
                    
                    const { error } = await supabase
                        .from('messages')
                        .insert([newMessage]);

                    if (error) {
                        console.error('Erreur d\'envoi vocal:', error);
                        showToast('Erreur lors de l\'envoi du message vocal', true);
                    }
                };

                stream.getTracks().forEach(track => track.stop());
            });

            mediaRecorder.start();
            isRecording = true;
            voiceBtn.classList.add('recording');
            voiceBtn.innerHTML = '<i class="fas fa-stop"></i>';
            chatInputEl.style.display = 'none';
            recordingStatus.classList.remove('hidden');
            
            recordingDuration = 0;
            recordingTime.textContent = '0:00';
            recordingInterval = setInterval(() => {
                recordingDuration++;
                const mins = Math.floor(recordingDuration / 60);
                const secs = recordingDuration % 60;
                recordingTime.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
            }, 1000);

        } catch (err) {
            console.error('Erreur micro:', err);
            showToast('Microphone non autorisé ou indisponible', true);
        }
    } else {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
            mediaRecorder.stop();
        }
        
        isRecording = false;
        voiceBtn.classList.remove('recording');
        voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
        chatInputEl.style.display = 'block';
        recordingStatus.classList.add('hidden');
        
        clearInterval(recordingInterval);
    }
}

function setupChatRealtime() {
    if (chatSubscription) return;

    chatSubscription = supabase
        .channel('public:messages')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
            const newMessage = payload.new;
            messages.push(newMessage);
            renderMessages();

            // Notification si pas sur l'onglet chat
            const activeTab = document.querySelector('.nav-item.active').getAttribute('data-tab');
            if (activeTab !== 'chat' && newMessage.sender !== currentAdmin.username) {
                unreadCount++;
                chatBadge.textContent = unreadCount;
                chatBadge.classList.remove('hidden');
                
                // Petit effet sonore ou visuel optionnel
                const navItem = document.querySelector('.nav-item[data-tab="chat"]');
                navItem.style.animation = 'pulse 0.5s ease 2';
                setTimeout(() => navItem.style.animation = '', 1000);
            }
        })
        .subscribe();
}

// --- Utilities ---
function showToast(message, isError = false) {
    const toast = document.createElement('div');
    toast.className = `toast ${isError ? 'error-toast' : ''}`;
    toast.innerHTML = `<i class="fas ${isError ? 'fa-exclamation-circle' : 'fa-check-circle'}" style="color: ${isError ? '#ef4444' : 'var(--accent-confirmed)'};"></i> <span>${message}</span>`;
    document.body.appendChild(toast);
    toast.offsetHeight;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400);
    }, 3000);
}

function exportToCSV() {
    const activeTab = document.querySelector('.nav-item.active')?.getAttribute('data-tab') || 'orders';
    let targetOrders = [];
    let filename = 'export';

    if (activeTab === 'usma-orders') {
        targetOrders = orders.filter(o => o.product.startsWith('[USMA]'));
        filename = `export_usma_${Date.now()}.csv`;
    } else {
        targetOrders = orders.filter(o => !o.product.startsWith('[USMA]'));
        filename = `export_classic_${Date.now()}.csv`;
    }

    if (targetOrders.length === 0) return alert('Aucune donnée.');
    const headers = ['Client', 'Produit', 'Telephone', 'Prix', 'Date', 'Statut', 'Admin'];
    const rows = targetOrders.map(o => {
        let pName = o.product;
        if (pName.startsWith('[USMA] ')) pName = pName.replace('[USMA] ', '');
        else if (pName.startsWith('[USMA]')) pName = pName.replace('[USMA]', '');
        return [o.client_name, pName, o.phone, o.price, o.created_at, o.status, o.admin_user];
    });
    
    let csvContent = "data:text/csv;charset=utf-8," + headers.join(",") + "\n" + rows.map(e => e.join(",")).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

function updateFormTheme(category) {
    const formContainer = document.querySelector('.form-container');
    if (!formContainer) return;
    if (category === 'usma') {
        formContainer.classList.add('usma-form-theme');
    } else {
        formContainer.classList.remove('usma-form-theme');
    }
}

// Exposer les fonctions au window pour le HTML (Mode Module)
window.toggleOrderStatus = toggleOrderStatus;
window.deleteOrder = deleteOrder;
window.exportToCSV = exportToCSV;
window.showTab = showTab;
window.startEditOrder = startEditOrder;
