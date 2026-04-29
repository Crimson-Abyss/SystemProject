import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FaEdit, FaTrash, FaPlus, FaBox, FaGift, FaSearch, FaCloudUploadAlt, FaTimes, FaImage, FaSyncAlt } from 'react-icons/fa';

const AdminProducts = () => {
  const [activeTab, setActiveTab] = useState('products');
  const [items, setItems] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [imagePreview, setImagePreview] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [reseeding, setReseeding] = useState(false);
  const fileInputRef = useRef(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint = activeTab === 'products' ? '/api/products' : '/api/rewards';
      const response = await fetch(endpoint);
      if (response.ok) {
        const data = await response.json();
        setItems(data);
      }
    } catch (error) {
      console.error('Error fetching items:', error);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this item?')) return;
    const token = localStorage.getItem('token');

    if (!token){
      alert("You are not logged in")
      return;
    }
    
    try {
      const endpoint = activeTab === 'products' ? `/api/products/${id}` : `/api/rewards/${id}`;
      const response = await fetch(endpoint, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        fetchItems();
      }
    } catch (error) {
      console.error('Error deleting item:', error);
    }
  };

  const handleImageUpload = (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Please upload an image file (PNG, JPG, GIF, WebP)');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert('Image must be less than 5MB');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target.result;
      setImagePreview(base64);
      setFormData(prev => ({ ...prev, image: base64 }));
    };
    reader.readAsDataURL(file);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    handleImageUpload(file);
  };

  const removeImage = () => {
    setImagePreview(null);
    setFormData(prev => ({ ...prev, image: '' }));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const token = localStorage.getItem('token');

    if (!token){
      alert("You are not logged in")
      return;
    }
    try {
      const endpoint = activeTab === 'products' ? '/api/products' : '/api/rewards';
      const url = editingItem ? `${endpoint}/${editingItem.id}` : endpoint;
      const method = editingItem ? 'PUT' : 'POST';
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(formData)
      });

      if (response.ok) {
        setIsModalOpen(false);
        setEditingItem(null);
        setFormData({});
        setImagePreview(null);
        fetchItems();
      }
    } catch (error) {
      console.error('Error saving item:', error);
    }
  };

  const openModal = (item = null) => {
    setEditingItem(item);
    setFormData(item || {});
    setImagePreview(item?.image || null);
    setIsModalOpen(true);
  };

  const handleReseed = async () => {
    if (!window.confirm('⚠️ This will DELETE all existing products and reset the menu to defaults. Any uploaded images will be lost. Continue?')) return;
    const token = localStorage.getItem('token');
    if (!token) { alert('You are not logged in'); return; }
    setReseeding(true);
    try {
      const response = await fetch('/api/admin/reseed-products', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        fetchItems();
      } else {
        const data = await response.json();
        alert(data.message || 'Failed to reseed products');
      }
    } catch (error) {
      console.error('Error reseeding:', error);
      alert('Error reseeding products');
    } finally {
      setReseeding(false);
    }
  };

  const filteredItems = items.filter(item => {
    const searchString = (item.name || item.title || '').toLowerCase() + ' ' + (item.description || '').toLowerCase();
    return searchString.includes(searchQuery.toLowerCase());
  });

  // Glassmorphism style constants
  const glassCard = 'backdrop-blur-xl bg-white/[0.04] border border-white/[0.08] shadow-[0_8px_32px_rgba(0,0,0,0.3)]';
  const glassInput = 'backdrop-blur-md bg-white/[0.06] border border-white/[0.1] text-white placeholder:text-gray-500 focus:border-emerald-500/50 focus:ring-1 focus:ring-emerald-500/20 focus:bg-white/[0.08] transition-all duration-300';

  return (
    <div className="space-y-6 animate-fade-in-up">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-['Outfit'] mb-1">
            Catalog Management
          </h2>
          <p className="text-gray-400 text-sm">Manage your store's products and loyalty rewards.</p>
        </div>
        <div className="flex gap-3 w-full sm:w-auto">
          <button
            onClick={handleReseed}
            disabled={reseeding}
            className="flex items-center justify-center px-4 py-2.5 bg-amber-500/15 hover:bg-amber-500/25 text-amber-400 hover:text-amber-300 border border-amber-500/25 hover:border-amber-500/40 rounded-xl font-bold transition-all duration-300 backdrop-blur-md group shadow-lg shadow-amber-500/10 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
            title="Reset menu to default products"
          >
            <FaSyncAlt className={`mr-2 ${reseeding ? 'animate-spin' : 'group-hover:rotate-180 transition-transform duration-500'}`} />
            {reseeding ? 'Reseeding...' : 'Reset Menu'}
          </button>
          <button
            onClick={() => openModal()}
            className="flex-1 sm:flex-none flex items-center justify-center px-5 py-2.5 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 hover:text-emerald-300 border border-emerald-500/30 hover:border-emerald-500/50 rounded-xl font-bold transition-all duration-300 backdrop-blur-md group shadow-lg shadow-emerald-500/10 hover:shadow-emerald-500/20"
          >
            <FaPlus className="mr-2 group-hover:rotate-90 transition-transform duration-300" /> Add New Item
          </button>
        </div>
      </div>

      <div className={`${glassCard} rounded-2xl overflow-hidden`}>
        {/* Tabs and Search */}
        <div className="p-4 sm:p-6 border-b border-white/[0.06] flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex w-full md:w-auto backdrop-blur-md bg-white/[0.04] rounded-xl p-1 border border-white/[0.06]">
            <button
              onClick={() => setActiveTab('products')}
              className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-2 rounded-lg font-bold text-sm transition-all duration-300 ${
                activeTab === 'products'
                  ? 'bg-emerald-500/15 text-emerald-400 shadow-[inset_0_1px_1px_rgba(255,255,255,0.05)] ring-1 ring-emerald-500/30 backdrop-blur-lg'
                  : 'text-gray-400 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <FaBox /> Products
            </button>
            <button
              onClick={() => setActiveTab('rewards')}
              className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-2 rounded-lg font-bold text-sm transition-all duration-300 ${
                activeTab === 'rewards'
                  ? 'bg-amber-500/15 text-amber-400 shadow-[inset_0_1px_1px_rgba(255,255,255,0.05)] ring-1 ring-amber-500/30 backdrop-blur-lg'
                  : 'text-gray-400 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <FaGift /> Rewards
            </button>
          </div>

          <div className="relative w-full md:w-auto">
            <FaSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              type="text"
              placeholder={`Search ${activeTab}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`w-full md:w-64 pl-10 pr-4 py-2 rounded-xl text-sm ${glassInput}`}
            />
          </div>
        </div>

        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          {loading ? (
             <div className="flex flex-col items-center justify-center p-12 text-gray-500 animate-pulse">
                <div className="w-8 h-8 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mb-4" />
                <p>Loading items...</p>
             </div>
          ) : (
             <table className="w-full text-left border-collapse">
                <thead className="backdrop-blur-md bg-white/[0.03] border-b border-white/[0.06] text-gray-400 text-xs uppercase tracking-wider font-bold">
                  <tr>
                    <th className="px-6 py-4">Item Details</th>
                    <th className="px-6 py-4">Description</th>
                    <th className="px-6 py-4">
                      {activeTab === 'products' ? 'Price' : 'Cost'}
                    </th>
                    <th className="px-6 py-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {filteredItems.length > 0 ? filteredItems.map((item) => (
                    <tr key={item.id} className="hover:bg-white/[0.04] transition-colors duration-200 group">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                           <div className="w-10 h-10 rounded-lg backdrop-blur-md bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-xl overflow-hidden shadow-inner">
                              {item.image ? <img src={item.image} alt={item.name} className="w-full h-full object-cover" /> : (activeTab === 'products' ? '🧋' : '🎁')}
                           </div>
                           <div>
                              <div className="font-bold text-white text-sm">{item.name || item.title}</div>
                              {item.category && <div className="text-xs text-gray-500 mt-0.5">{item.category}</div>}
                           </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-400 max-w-xs truncate">
                        {item.description}
                      </td>
                      <td className="px-6 py-4">
                         <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border backdrop-blur-md ${
                            activeTab === 'products' 
                               ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                               : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                         }`}>
                           {activeTab === 'products' ? `₱${parseFloat(typeof item.price === 'string' ? item.price.replace('₱','') : item.price).toFixed(2)}` : `${item.cost} pts`}
                         </span>
                      </td>
                      <td className="px-6 py-4">
                         <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                            <button onClick={() => openModal(item)} className="p-2 text-gray-400 hover:text-emerald-400 hover:bg-emerald-500/10 rounded-lg transition-colors duration-200" title="Edit Item">
                              <FaEdit />
                            </button>
                            <button onClick={() => handleDelete(item.id)} className="p-2 text-gray-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors duration-200" title="Delete Item">
                              <FaTrash />
                            </button>
                         </div>
                      </td>
                    </tr>
                  )) : (
                     <tr>
                        <td colSpan="4" className="px-6 py-12 text-center text-gray-500">
                           No items found matching your search.
                        </td>
                     </tr>
                  )}
                </tbody>
             </table>
          )}
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden p-4 space-y-4">
            {loading ? (
                 <div className="flex justify-center p-8"><div className="w-8 h-8 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" /></div>
            ) : filteredItems.length > 0 ? filteredItems.map((item) => (
                <div key={item.id} className={`${glassCard} rounded-xl p-4 flex flex-col gap-3 hover:bg-white/[0.06] transition-all duration-200`}>
                    <div className="flex items-center gap-3">
                         <div className="w-12 h-12 rounded-lg backdrop-blur-md bg-white/[0.06] border border-white/[0.1] flex items-center justify-center text-xl overflow-hidden shadow-inner flex-shrink-0">
                            {item.image ? <img src={item.image} alt={item.name} className="w-full h-full object-cover" /> : (activeTab === 'products' ? '🧋' : '🎁')}
                         </div>
                         <div className="flex-1">
                             <div className="font-bold text-white">{item.name || item.title}</div>
                             <div className={`mt-1 inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${
                            activeTab === 'products' 
                               ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' 
                               : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                         }`}>
                           {activeTab === 'products' ? `₱${typeof item.price === 'string' ? parseFloat(item.price.replace('₱','')).toFixed(2) : item.price?.toFixed(2)}` : `${item.cost} pts`}
                         </div>
                         </div>
                    </div>
                    <p className="text-sm text-gray-400 line-clamp-2">{item.description}</p>
                    <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
                         <button onClick={() => openModal(item)} className="p-2 text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 rounded-lg transition-colors text-sm font-medium flex items-center gap-1">
                              <FaEdit /> Edit
                            </button>
                            <button onClick={() => handleDelete(item.id)} className="p-2 text-rose-400 bg-rose-500/10 hover:bg-rose-500/20 rounded-lg transition-colors text-sm font-medium flex items-center gap-1">
                              <FaTrash /> Delete
                            </button>
                    </div>
                </div>
            )) : (
                 <div className="text-center p-8 text-gray-500">No items found.</div>
            )}
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in">
          <div 
            className={`${glassCard} rounded-2xl max-w-lg w-full p-6 sm:p-8 transform transition-all max-h-[90vh] overflow-y-auto custom-scrollbar`}
            style={{ boxShadow: '0 8px 32px rgba(16, 185, 129, 0.08), 0 0 0 1px rgba(255,255,255,0.05)' }}
          >
            <h3 className="text-xl font-bold mb-6 text-white font-['Outfit'] flex items-center gap-2">
              <div className="p-2 bg-emerald-500/15 text-emerald-400 rounded-lg backdrop-blur-md border border-emerald-500/20">
                 {activeTab === 'products' ? <FaBox size={16} /> : <FaGift size={16} />}
              </div>
              {editingItem ? 'Edit' : 'Add New'} {activeTab === 'products' ? 'Product' : 'Reward'}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Image Upload — Products only */}
              {activeTab === 'products' && (
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">Product Image</label>
                  <div
                    className={`relative rounded-xl border-2 border-dashed transition-all duration-300 overflow-hidden ${
                      isDragging
                        ? 'border-emerald-400 bg-emerald-500/10 scale-[1.02]'
                        : imagePreview
                        ? 'border-white/[0.1] bg-white/[0.04]'
                        : 'border-white/[0.1] bg-white/[0.04] hover:border-white/[0.2] hover:bg-white/[0.06]'
                    }`}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                  >
                    {imagePreview ? (
                      <div className="relative group">
                        <img
                          src={imagePreview}
                          alt="Preview"
                          className="w-full h-48 object-contain rounded-xl bg-black/20 p-2"
                        />
                        {/* Hover overlay */}
                        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-all duration-300 rounded-xl flex items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="px-4 py-2 text-xs font-bold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-lg backdrop-blur-md transition-all duration-200 flex items-center gap-1.5"
                          >
                            <FaImage size={12} /> Replace
                          </button>
                          <button
                            type="button"
                            onClick={removeImage}
                            className="px-4 py-2 text-xs font-bold text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-lg backdrop-blur-md transition-all duration-200 flex items-center gap-1.5"
                          >
                            <FaTimes size={12} /> Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-10 flex flex-col items-center gap-3 text-gray-500 hover:text-gray-300 transition-colors duration-200 cursor-pointer"
                      >
                        <div className="w-14 h-14 rounded-2xl bg-white/[0.06] border border-white/[0.1] flex items-center justify-center backdrop-blur-md group-hover:scale-110 transition-transform">
                          <FaCloudUploadAlt className="text-2xl text-emerald-400/60" />
                        </div>
                        <div className="text-center">
                          <p className="text-sm font-medium text-gray-400">
                            {isDragging ? 'Drop image here...' : 'Click to upload or drag & drop'}
                          </p>
                          <p className="text-xs text-gray-600 mt-1">PNG, JPG, GIF, WebP · Max 5MB</p>
                        </div>
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleImageUpload(e.target.files[0])}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Name / Title</label>
                <input
                  type="text"
                  required
                  className={`w-full px-4 py-2.5 rounded-xl text-sm ${glassInput}`}
                  value={formData.name || formData.title || ''}
                  onChange={(e) => setFormData({ ...formData, [activeTab === 'products' ? 'name' : 'title']: e.target.value })}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Description</label>
                <textarea
                  required
                  rows={3}
                  className={`w-full px-4 py-2.5 rounded-xl text-sm resize-none custom-scrollbar ${glassInput}`}
                  value={formData.description || ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-400 mb-1">
                      {activeTab === 'products' ? 'Price (₱)' : 'Cost (Points)'}
                    </label>
                    <input
                      type="number"
                      step={activeTab === 'products' ? "0.01" : "1"}
                      required
                      className={`w-full px-4 py-2.5 rounded-xl text-sm ${glassInput}`}
                      value={formData.price || formData.cost || ''}
                      onChange={(e) => setFormData({ ...formData, [activeTab === 'products' ? 'price' : 'cost']: e.target.value ? parseFloat(e.target.value) : '' })}
                    />
                  </div>
                  {activeTab === 'products' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-1">Category</label>
                        <input
                          type="text"
                          className={`w-full px-4 py-2.5 rounded-xl text-sm ${glassInput}`}
                          value={formData.category || ''}
                          onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                          placeholder="e.g., Milk Tea"
                        />
                      </div>
                  )}
              </div>
              {activeTab === 'products' && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-400 mb-1">Rating</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="5"
                      className={`w-full px-4 py-2.5 rounded-xl text-sm ${glassInput}`}
                      value={formData.rating || ''}
                      onChange={(e) => setFormData({ ...formData, rating: e.target.value ? parseFloat(e.target.value) : '' })}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-400 mb-1">Badge (Optional)</label>
                    <input
                      type="text"
                      className={`w-full px-4 py-2.5 rounded-xl text-sm ${glassInput}`}
                      value={formData.badge || ''}
                      onChange={(e) => setFormData({ ...formData, badge: e.target.value })}
                      placeholder="e.g., Bestseller"
                    />
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-3 pt-4 border-t border-white/[0.06] mt-6">
                <button
                  type="button"
                  onClick={() => { setIsModalOpen(false); setImagePreview(null); }}
                  className="px-5 py-2.5 text-sm font-bold text-gray-400 backdrop-blur-md bg-white/[0.06] hover:bg-white/[0.1] hover:text-white border border-white/[0.1] rounded-xl transition-all duration-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2.5 text-sm font-bold text-white bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/30 hover:border-emerald-500/50 rounded-xl shadow-lg shadow-emerald-500/10 hover:shadow-emerald-500/20 backdrop-blur-md transition-all duration-300"
                >
                  {editingItem ? 'Save Changes' : 'Create Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminProducts;
