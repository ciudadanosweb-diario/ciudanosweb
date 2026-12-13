import { useState, useEffect, Suspense, lazy } from 'react';
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { supabase, Article } from './lib/supabase';
import Header from './components/Header';
import CategoryNav from './components/CategoryNav';
import FeaturedCarousel from './components/FeaturedCarousel';
import ArticleCard from './components/ArticleCard';
import Sidebar from './components/Sidebar';
import LoginAdmin from './components/LoginAdmin';
import Pagination from './components/Pagination';

// Lazy load heavy components
const AdminPanel = lazy(() => import('./components/AdminPanel'));
const ArticleDetail = lazy(() => import('./pages/ArticleDetail'));
const ArticleEditPage = lazy(() => import('./pages/ArticleEditPage'));

function App() {
  const { user, loading, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [articles, setArticles] = useState<Article[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [showLoginAdmin, setShowLoginAdmin] = useState(false);
  const [forceLoaded, setForceLoaded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalArticles, setTotalArticles] = useState(0);
  const itemsPerPage = 12; // 3 columnas × 4 filas = 12 artículos por página

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    setCurrentPage(1); // Resetear a página 1 cuando cambia la categoría
    loadArticles(1);
  }, [selectedCategory]);

  useEffect(() => {
    if (currentPage !== 1) {
      loadArticles(currentPage);
    }
  }, [currentPage]);

  // Timeout de seguridad para forzar carga después de 15 segundos
  useEffect(() => {
    const timer = setTimeout(() => {
      console.log('⏰ Timeout de App: forzando carga completa');
      setForceLoaded(true);
    }, 15000);

    return () => clearTimeout(timer);
  }, []);

  // Redirigir a la página principal si el usuario cierra sesión mientras está en /admin
  useEffect(() => {
    if (!loading && !user && location.pathname === '/admin') {
      console.log('Usuario no autenticado en /admin, redirigiendo a inicio...');
      navigate('/');
    }
  }, [user, loading, location.pathname, navigate]);

  const loadArticles = async (page: number) => {
    try {
      const offset = (page - 1) * itemsPerPage;

      // Obtener el total de artículos
      let countQuery = supabase
        .from('articles')
        .select('*', { count: 'exact', head: true })
        .not('published_at', 'is', null);

      if (selectedCategory) {
        countQuery = countQuery.eq('category', selectedCategory);
      }

      const { count } = await countQuery;
      setTotalArticles(count || 0);

      // Obtener los artículos paginados
      let query = supabase
        .from('articles')
        .select('*')
        .not('published_at', 'is', null)
        .order('published_at', { ascending: false })
        .range(offset, offset + itemsPerPage - 1);

      if (selectedCategory) {
        query = query.eq('category', selectedCategory);
      }

      const { data } = await query;
      if (data) {
        setArticles(data);
        // Scroll al top cuando cambia la página
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (error) {
      console.error('Error loading articles:', error);
      setArticles([]);
    }
  };

  if (loading && !forceLoaded) {
    return (
      <div className="min-h-screen bg-gray-100 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Cargando...</p>
          <p className="mt-2 text-sm text-gray-500">Si tarda demasiado, la página se cargará automáticamente en unos segundos</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <Header />
      <div className="h-1 bg-orange-500"></div>
      <CategoryNav selectedCategory={selectedCategory} onSelectCategory={setSelectedCategory} />
      
      <div className="flex-1 flex flex-col lg:flex-row">
        <div className="flex-1">
          <Suspense fallback={
            <div className="min-h-screen bg-gray-100 flex items-center justify-center">
              <div className="text-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-600 mx-auto"></div>
                <p className="mt-4 text-gray-600">Cargando...</p>
              </div>
            </div>
          }>
            <Routes>
            <Route
              path="/"
              element={
                <>
                  <div className="mb-6">
                    <FeaturedCarousel />
                  </div>

                  <div className="container mx-auto px-4 py-8">
                    <div className="lg:col-span-2">
                      <h2 className="text-3xl font-bold text-gray-900 mb-6">
                        {selectedCategory ? 'Artículos por Categoría' : 'Últimas Noticias'}
                      </h2>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {articles.map((article) => (
                          <ArticleCard
                            key={article.id}
                            article={article}
                            onClick={() => {
                              // No hacer nada, la navegación se maneja en ArticleCard
                            }}
                          />
                        ))}
                      </div>
                      {articles.length === 0 && (
                        <div className="text-center py-12">
                          <p className="text-gray-500 text-lg">No hay artículos disponibles</p>
                        </div>
                      )}

                      {totalArticles > itemsPerPage && (
                        <Pagination
                          currentPage={currentPage}
                          totalPages={Math.ceil(totalArticles / itemsPerPage)}
                          totalItems={totalArticles}
                          itemsPerPage={itemsPerPage}
                          onPageChange={setCurrentPage}
                        />
                      )}
                    </div>
                  </div>
                </>
              }
            />
            <Route path="/article/:id" element={<ArticleDetail />} />
            <Route
              path="/admin"
              element={
                user && isAdmin ? (
                  <AdminPanel />
                ) : (
                  <div className="container mx-auto px-4 py-12 text-center">
                    <p className="text-xl text-gray-600">
                      {user ? 'No tienes permisos para acceder al panel de administración' : 'Debes iniciar sesión para acceder al panel de administración'}
                    </p>
                  </div>
                )
              }
            />
            <Route
              path="/admin/articles/new"
              element={
                user && isAdmin ? (
                  <ArticleEditPage />
                ) : (
                  <div className="container mx-auto px-4 py-12 text-center">
                    <p className="text-xl text-gray-600">Acceso denegado</p>
                  </div>
                )
              }
            />
            <Route
              path="/admin/articles/edit/:id"
              element={
                user && isAdmin ? (
                  <ArticleEditPage />
                ) : (
                  <div className="container mx-auto px-4 py-12 text-center">
                    <p className="text-xl text-gray-600">Acceso denegado</p>
                  </div>
                )
              }
            />
            </Routes>
          </Suspense>
        </div>

        <div className="w-full lg:w-80 px-4 py-8">
          <Sidebar />
        </div>
      </div>

      {showLoginAdmin && <LoginAdmin onClose={() => setShowLoginAdmin(false)} onLoginSuccess={() => { setShowLoginAdmin(false); navigate('/admin'); }} />}

      <footer className="bg-gray-900 text-white py-8">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between">
            <div className="text-center flex-1">
              <p className="text-lg font-bold mb-2">Ciudadanos - Diario Digital</p>
              <p className="text-gray-400 text-sm">Tu fuente confiable de noticias</p>
            </div>
            <button
              onClick={() => user ? navigate('/admin') : setShowLoginAdmin(true)}
              className="flex items-center space-x-2 bg-orange-500 hover:bg-orange-600 px-4 py-2 rounded-lg transition-colors text-white text-sm whitespace-nowrap"
            >
              <span>Panel Admin</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
