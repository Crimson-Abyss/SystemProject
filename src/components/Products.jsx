import React, { useState, useEffect, useMemo } from 'react';
import { FiShoppingBag, FiStar, FiCoffee, FiSearch, FiX } from 'react-icons/fi';
import { useCart } from './CartContext.jsx';
import { ProductGridSkeleton } from './SkeletonLoader.jsx';

// Customization Modal Component
const CustomizeModal = ({ product, onClose, onConfirm }) => {
  const sizes = product.sizes && Object.keys(product.sizes).length > 0 ? product.sizes : null;
  const [selectedSize, setSelectedSize] = useState(sizes ? Object.keys(sizes)[0] : null);
  const [sugarLevel, setSugarLevel] = useState('100%');
  const [instructions, setInstructions] = useState('');

  const sugarOptions = ['100%', '75%', '50%', '25%', '0%'];

  const currentPrice = selectedSize && sizes ? sizes[selectedSize] : product.price;

  const handleConfirm = () => {
    onConfirm({
      ...product,
      price: currentPrice,
      selectedSize,
      sugarLevel,
      instructions: instructions.trim(),
      cartName: selectedSize ? `${product.name} (${selectedSize})` : product.name,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="relative bg-white dark:bg-[#12172b] rounded-2xl shadow-2xl border border-gray-200/50 dark:border-white/10 w-full max-w-md overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="relative h-32 bg-gray-100 dark:bg-white/5 overflow-hidden">
          {product.image ? (
            <img src={product.image} alt={product.name} className="w-full h-full object-cover opacity-80" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <FiCoffee className="w-12 h-12 text-gray-300 dark:text-gray-700" />
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
          <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
            <div>
              <h3 className="text-lg font-bold text-white">{product.name}</h3>
              <p className="text-sm text-gray-300">{product.description}</p>
            </div>
            <span className="text-xl font-bold text-emerald-400">₱{currentPrice}</span>
          </div>
          <button onClick={onClose} className="absolute top-3 right-3 bg-black/40 hover:bg-black/60 text-white rounded-full p-1.5 transition-colors">
            <FiX className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Size Selection */}
          {sizes && (
            <div>
              <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Size</label>
              <div className="flex gap-2">
                {Object.entries(sizes).map(([size, sizePrice]) => (
                  <button
                    key={size}
                    onClick={() => setSelectedSize(size)}
                    className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                      selectedSize === size
                        ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
                        : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-gray-200 dark:border-white/10'
                    }`}
                  >
                    {size} — ₱{sizePrice}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Sugar Level */}
          <div>
            <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Sugar Level</label>
            <div className="flex gap-1.5">
              {sugarOptions.map((level) => (
                <button
                  key={level}
                  onClick={() => setSugarLevel(level)}
                  className={`flex-1 py-2 rounded-xl text-xs font-semibold transition-all ${
                    sugarLevel === level
                      ? 'bg-amber-500 text-white shadow-md shadow-amber-500/30'
                      : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 border border-gray-200 dark:border-white/10'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          {/* Special Instructions */}
          <div>
            <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">Special Instructions</label>
            <textarea
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g. Less ice, extra shot..."
              rows={2}
              maxLength={100}
              className="w-full rounded-xl border-gray-200 dark:border-white/10 dark:bg-white/5 dark:text-white focus:border-emerald-500 focus:ring-emerald-500/30 transition-all placeholder:text-gray-400 dark:placeholder:text-gray-600 text-sm resize-none py-2.5"
            />
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1 text-right">{instructions.length}/100</p>
          </div>

          {/* Confirm Button */}
          <button
            onClick={handleConfirm}
            className="w-full btn-primary py-3 text-base flex items-center justify-center gap-2 font-bold"
          >
            <FiShoppingBag className="w-5 h-5" />
            Add to Cart — ₱{currentPrice}
          </button>
        </div>
      </div>
    </div>
  );
};

const Products = () => {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('Coffee');
  const [searchQuery, setSearchQuery] = useState('');
  const [customizeProduct, setCustomizeProduct] = useState(null);
  const { addToCart } = useCart();

  useEffect(() => {
    const fetchProducts = async () => {
      setIsLoading(true);
      try {
        const response = await fetch('/api/products');
        if (response.ok) {
          const data = await response.json();
          setItems(data);
        }
      } catch (error) {
        console.error('Failed to fetch products:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchProducts();
  }, []);



  const filteredItems = useMemo(() => {
    let filtered = items.filter(p => p.category === activeCategory);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(p => p.name.toLowerCase().includes(q) || (p.description && p.description.toLowerCase().includes(q)));
    }
    return filtered;
  }, [items, activeCategory, searchQuery]);

  // Group by subcategory
  const grouped = useMemo(() => {
    const groups = {};
    filteredItems.forEach(item => {
      const sub = item.subcategory || 'Other';
      if (!groups[sub]) groups[sub] = [];
      groups[sub].push(item);
    });
    return groups;
  }, [filteredItems]);

  const handleOpenCustomize = (product) => {
    setCustomizeProduct(product);
  };

  const handleConfirmAdd = (customizedProduct) => {
    addToCart(customizedProduct);
    setCustomizeProduct(null);
  };

  return (
    <main className="flex-1 p-6 sm:p-10 overflow-y-auto bg-gray-50 dark:bg-[#0a0e18]">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between mb-6 gap-4 animate-fade-in">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-800 dark:text-white font-[Outfit]">Our Menu</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">{filteredItems.length} items available</p>
        </div>
        {/* Search Bar */}
        <div className="relative w-full md:w-72">
          <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 w-4 h-4" />
          <input
            type="search"
            placeholder="Search menu..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 focus:ring-emerald-500 focus:border-emerald-500 transition-all dark:text-white dark:placeholder:text-gray-600"
          />
        </div>
      </div>



      {/* Products Grid */}
      {isLoading ? (
        <ProductGridSkeleton count={8} />
      ) : (
        <div className="space-y-10">
          {Object.entries(grouped).map(([subcategory, products], groupIndex) => (
            <div key={subcategory} className="animate-fade-in-up" style={{ animationDelay: `${groupIndex * 100}ms` }}>
              {/* Subcategory Header */}
              <div className="flex items-center gap-3 mb-5">
                <div className="h-8 w-1 rounded-full bg-linear-to-b from-emerald-500 to-teal-500" />
                <h2 className="text-lg font-bold text-gray-800 dark:text-white font-[Outfit]">{subcategory}</h2>
                <span className="text-xs text-gray-400 dark:text-gray-500 bg-gray-100 dark:bg-white/5 px-2 py-0.5 rounded-full">{products.length}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {products.map((p, i) => (
                  <div
                    key={p.id}
                    className="bg-white dark:bg-white/5 rounded-xl shadow-md overflow-hidden border border-gray-200/50 dark:border-white/10 transition-all duration-300 hover-lift card-shine flex flex-col group animate-fade-in-up"
                    style={{ animationDelay: `${i * 50}ms` }}
                  >
                    {/* Image */}
                    <div className="relative w-full h-36 bg-gray-100 dark:bg-white/5 overflow-hidden">
                      {p.badge && (
                        <div className="absolute top-2 left-2 z-10 bg-linear-to-r from-emerald-500 to-teal-500 text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-md uppercase tracking-wider">
                          {p.badge}
                        </div>
                      )}
                      {p.image ? (
                        <img src={p.image} alt={p.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <FiCoffee className="w-10 h-10 text-gray-300 dark:text-gray-700" />
                        </div>
                      )}
                    </div>

                    {/* Content */}
                    <div className="p-4 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-sm text-gray-800 dark:text-white leading-snug">{p.name}</h3>
                        {p.rating && (
                          <div className="flex items-center gap-0.5 text-amber-500 shrink-0">
                            <FiStar className="w-3 h-3 fill-current" />
                            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">{p.rating}</span>
                          </div>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex-1 line-clamp-2">{p.description}</p>

                      {/* Size Tags (preview only) */}
                      {p.sizes && Object.keys(p.sizes).length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {Object.entries(p.sizes).map(([size, sizePrice]) => (
                            <span
                              key={size}
                              className="text-[10px] font-semibold px-2 py-1 rounded-lg bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-400"
                            >
                              {size} ₱{sizePrice}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Price + Add */}
                      <div className="mt-3 flex items-center justify-between">
                        <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                          ₱{p.price}
                        </span>
                        <button
                          onClick={() => handleOpenCustomize(p)}
                          className="btn-primary text-xs px-3 py-2 flex items-center gap-1"
                        >
                          <FiShoppingBag className="h-3.5 w-3.5" /> Add
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {filteredItems.length === 0 && (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400 dark:text-gray-500">
              <FiSearch className="w-12 h-12 mb-4 opacity-50" />
              <p className="text-lg font-medium">No items found</p>
              <p className="text-sm mt-1">Try a different search or category</p>
            </div>
          )}
        </div>
      )}

      {/* Customization Modal */}
      {customizeProduct && (
        <CustomizeModal
          product={customizeProduct}
          onClose={() => setCustomizeProduct(null)}
          onConfirm={handleConfirmAdd}
        />
      )}
    </main>
  );
};

export default Products;
