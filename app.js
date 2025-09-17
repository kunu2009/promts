// Service Worker Registration
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js')
        .then(reg => console.log('Service Worker registered'))
        .catch(err => console.error('Service Worker registration failed:', err));
}

// Data Management
class PromptManager {
    constructor() {
        this.prompts = this.loadPrompts();
        this.currentEditId = null;
    }

    loadPrompts() {
        const stored = localStorage.getItem('aiPrompts');
        return stored ? JSON.parse(stored) : [];
    }

    savePrompts() {
        localStorage.setItem('aiPrompts', JSON.stringify(this.prompts));
    }

    addPrompt(promptData) {
        const prompt = {
            id: Date.now().toString(),
            createdAt: new Date().toISOString(),
            ...promptData
        };
        this.prompts.unshift(prompt);
        this.savePrompts();
        return prompt;
    }

    updatePrompt(id, promptData) {
        const index = this.prompts.findIndex(p => p.id === id);
        if (index !== -1) {
            this.prompts[index] = {
                ...this.prompts[index],
                ...promptData,
                updatedAt: new Date().toISOString()
            };
            this.savePrompts();
            return this.prompts[index];
        }
        return null;
    }

    deletePrompt(id) {
        this.prompts = this.prompts.filter(p => p.id !== id);
        this.savePrompts();
    }

    getPrompt(id) {
        return this.prompts.find(p => p.id === id);
    }

    searchPrompts(query, category, tag) {
        return this.prompts.filter(prompt => {
            const matchesQuery = !query || 
                prompt.title.toLowerCase().includes(query.toLowerCase()) ||
                prompt.content.toLowerCase().includes(query.toLowerCase());
            
            const matchesCategory = !category || prompt.category === category;
            
            const matchesTag = !tag || 
                (prompt.tags && prompt.tags.split(',').some(t => 
                    t.trim().toLowerCase() === tag.toLowerCase()
                ));
            
            return matchesQuery && matchesCategory && matchesTag;
        });
    }

    getAllCategories() {
        const categories = new Set(this.prompts.map(p => p.category));
        return Array.from(categories).filter(Boolean).sort();
    }

    getAllTags() {
        const tags = new Set();
        this.prompts.forEach(p => {
            if (p.tags) {
                p.tags.split(',').forEach(tag => tags.add(tag.trim()));
            }
        });
        return Array.from(tags).filter(Boolean).sort();
    }

    exportData() {
        const dataStr = JSON.stringify(this.prompts, null, 2);
        const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
        const exportFileDefaultName = `ai-prompts-${new Date().toISOString().split('T')[0]}.json`;
        
        const linkElement = document.createElement('a');
        linkElement.setAttribute('href', dataUri);
        linkElement.setAttribute('download', exportFileDefaultName);
        linkElement.click();
    }

    importData(jsonData) {
        try {
            const imported = JSON.parse(jsonData);
            if (Array.isArray(imported)) {
                this.prompts = [...this.prompts, ...imported];
                this.savePrompts();
                return true;
            }
            return false;
        } catch (e) {
            return false;
        }
    }
}

// UI Controller
class UIController {
    constructor(promptManager) {
        this.promptManager = promptManager;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.renderPrompts();
        this.updateFilters();
    }

    setupEventListeners() {
        // Modal controls
        document.getElementById('addPromptBtn').addEventListener('click', () => this.openModal());
        document.querySelector('.close').addEventListener('click', () => this.closeModal());
        document.getElementById('cancelBtn').addEventListener('click', () => this.closeModal());
        
        // Form submission
        document.getElementById('promptForm').addEventListener('submit', (e) => this.handleSubmit(e));
        
        // Search and filters
        document.getElementById('searchInput').addEventListener('input', () => this.handleSearch());
        document.getElementById('categoryFilter').addEventListener('change', () => this.handleSearch());
        document.getElementById('tagFilter').addEventListener('change', () => this.handleSearch());
        
        // Import/Export
        document.getElementById('exportBtn').addEventListener('click', () => this.promptManager.exportData());
        document.getElementById('importBtn').addEventListener('click', () => {
            document.getElementById('importFile').click();
        });
        document.getElementById('importFile').addEventListener('change', (e) => this.handleImport(e));
        
        // Close modal on outside click
        window.addEventListener('click', (e) => {
            if (e.target === document.getElementById('promptModal')) {
                this.closeModal();
            }
        });
    }

    openModal(promptId = null) {
        const modal = document.getElementById('promptModal');
        const form = document.getElementById('promptForm');
        
        if (promptId) {
            const prompt = this.promptManager.getPrompt(promptId);
            if (prompt) {
                document.getElementById('modalTitle').textContent = 'Edit Prompt';
                document.getElementById('promptTitle').value = prompt.title;
                document.getElementById('promptCategory').value = prompt.category;
                document.getElementById('promptContent').value = prompt.content;
                document.getElementById('promptTags').value = prompt.tags || '';
                document.getElementById('promptPlatform').value = prompt.platform || 'universal';
                document.getElementById('promptVariables').value = prompt.variables || '';
                this.promptManager.currentEditId = promptId;
            }
        } else {
            document.getElementById('modalTitle').textContent = 'Add New Prompt';
            form.reset();
            this.promptManager.currentEditId = null;
        }
        
        modal.style.display = 'block';
        this.updateCategoryDatalist();
    }

    closeModal() {
        document.getElementById('promptModal').style.display = 'none';
        document.getElementById('promptForm').reset();
        this.promptManager.currentEditId = null;
    }

    handleSubmit(e) {
        e.preventDefault();
        
        const promptData = {
            title: document.getElementById('promptTitle').value,
            category: document.getElementById('promptCategory').value,
            content: document.getElementById('promptContent').value,
            tags: document.getElementById('promptTags').value,
            platform: document.getElementById('promptPlatform').value,
            variables: document.getElementById('promptVariables').value
        };
        
        if (this.promptManager.currentEditId) {
            this.promptManager.updatePrompt(this.promptManager.currentEditId, promptData);
            this.showToast('Prompt updated successfully!');
        } else {
            this.promptManager.addPrompt(promptData);
            this.showToast('Prompt added successfully!');
        }
        
        this.closeModal();
        this.renderPrompts();
        this.updateFilters();
    }

    handleSearch() {
        const query = document.getElementById('searchInput').value;
        const category = document.getElementById('categoryFilter').value;
        const tag = document.getElementById('tagFilter').value;
        
        const filtered = this.promptManager.searchPrompts(query, category, tag);
        this.renderPrompts(filtered);
    }

    handleImport(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const success = this.promptManager.importData(event.target.result);
                if (success) {
                    this.showToast('Prompts imported successfully!');
                    this.renderPrompts();
                    this.updateFilters();
                } else {
                    this.showToast('Import failed. Please check the file format.', true);
                }
            };
            reader.readAsText(file);
        }
        e.target.value = '';
    }

    renderPrompts(prompts = null) {
        const grid = document.getElementById('promptsGrid');
        const emptyState = document.getElementById('emptyState');
        const promptsToRender = prompts || this.promptManager.prompts;
        
        if (promptsToRender.length === 0) {
            grid.innerHTML = '';
            emptyState.style.display = 'block';
            return;
        }
        
        emptyState.style.display = 'none';
        grid.innerHTML = promptsToRender.map(prompt => this.createPromptCard(prompt)).join('');
        
        // Add event listeners to cards
        grid.querySelectorAll('.copy-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.copyToClipboard(btn.dataset.promptId);
            });
        });
        
        grid.querySelectorAll('.edit-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openModal(btn.dataset.promptId);
            });
        });
        
        grid.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.deletePrompt(btn.dataset.promptId);
            });
        });
    }

    createPromptCard(prompt) {
        const tags = prompt.tags ? prompt.tags.split(',').map(tag => 
            `<span class="tag">${tag.trim()}</span>`
        ).join('') : '';
        
        const platformBadge = prompt.platform && prompt.platform !== 'universal' ? 
            `<span class="prompt-platform">${prompt.platform}</span>` : '';
        
        return `
            <div class="prompt-card">
                ${platformBadge}
                <div class="prompt-header">
                    <div>
                        <div class="prompt-title">${this.escapeHtml(prompt.title)}</div>
                        <span class="prompt-category">${this.escapeHtml(prompt.category)}</span>
                    </div>
                </div>
                <div class="prompt-content">${this.escapeHtml(prompt.content)}</div>
                ${tags ? `<div class="prompt-tags">${tags}</div>` : ''}
                <div class="prompt-actions">
                    <button class="btn btn-primary btn-small copy-btn" data-prompt-id="${prompt.id}">Copy</button>
                    <button class="btn btn-secondary btn-small edit-btn" data-prompt-id="${prompt.id}">Edit</button>
                    <button class="btn btn-danger btn-small delete-btn" data-prompt-id="${prompt.id}">Delete</button>
                </div>
            </div>
        `;
    }

    copyToClipboard(promptId) {
        const prompt = this.promptManager.getPrompt(promptId);
        if (prompt) {
            let content = prompt.content;
            
            // Replace variables if any
            if (prompt.variables) {
                try {
                    const vars = JSON.parse(prompt.variables);
                    Object.keys(vars).forEach(key => {
                        content = content.replace(new RegExp(`{{${key}}}`, 'g'), vars[key]);
                    });
                } catch (e) {
                    console.error('Invalid variables JSON');
                }
            }
            
            navigator.clipboard.writeText(content).then(() => {
                this.showToast('Prompt copied to clipboard!');
            }).catch(() => {
                this.showToast('Failed to copy prompt', true);
            });
        }
    }

    deletePrompt(promptId) {
        if (confirm('Are you sure you want to delete this prompt?')) {
            this.promptManager.deletePrompt(promptId);
            this.renderPrompts();
            this.updateFilters();
            this.showToast('Prompt deleted successfully!');
        }
    }

    updateFilters() {
        // Update category filter options
        const categoryFilter = document.getElementById('categoryFilter');
        const currentCategory = categoryFilter.value;
        const categories = this.promptManager.getAllCategories();
        categoryFilter.innerHTML = '<option value="">All Categories</option>' +
            categories.map(c => `<option value="${this.escapeHtml(c)}">${this.escapeHtml(c)}</option>`).join('');
        if (categories.includes(currentCategory)) categoryFilter.value = currentCategory;

        // Update tag filter options
        const tagFilter = document.getElementById('tagFilter');
        const currentTag = tagFilter.value;
        const tags = this.promptManager.getAllTags();
        tagFilter.innerHTML = '<option value="">All Tags</option>' +
            tags.map(t => `<option value="${this.escapeHtml(t)}">${this.escapeHtml(t)}</option>`).join('');
        if (tags.includes(currentTag)) tagFilter.value = currentTag;
    }

    updateCategoryDatalist() {
        const datalist = document.getElementById('categories');
        const categories = this.promptManager.getAllCategories();
        datalist.innerHTML = categories.map(c => `<option value="${this.escapeHtml(c)}"></option>`).join('');
    }

    escapeHtml(str) {
        if (str == null) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    showToast(message, isError = false) {
        const toast = document.getElementById('toast');
        toast.textContent = message;
        toast.classList.toggle('error', !!isError);
        toast.classList.add('show');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => toast.classList.remove('show'), 2500);
    }
}

// Bootstrap the app once the DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    const manager = new PromptManager();
    // Expose to window for debugging if needed
    window.app = new UIController(manager);
});

