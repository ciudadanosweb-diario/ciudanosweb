import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY;

const supabase = supabaseUrl && supabaseKey 
  ? createClient(supabaseUrl, supabaseKey)
  : null;

function stripHtml(html) {
  if (!html) return '';
  return html.replace(/<[^>]*>/g, '').trim();
}

function truncateText(text, maxLength = 160) {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength).replace(/\s+\S*$/, '') + '...';
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function handler(event, context) {
  // Detectar si es un bot de redes sociales
  const userAgent = event.headers['user-agent'] || '';
  const isBot = /facebook|twitter|linkedin|whatsapp|telegram|discord|slack/i.test(userAgent) ||
                /bot|crawler|spider|scraper|facebookexternalhit|facebot|twitterbot|linkedinbot/i.test(userAgent);
  
  console.log('User Agent:', userAgent, 'Is Bot:', isBot);

  // Obtener el ID del artículo del path (para rewrites desde _redirects)
  const pathParts = event.path.split('/');
  const articleId = pathParts[pathParts.length - 1]; // Último segmento del path

  if (!articleId) {
    return {
      statusCode: 400,
      body: 'Missing article ID'
    };
  }

  // Si no es un bot, redirigir a la URL con hash para que cargue la SPA
  if (!isBot) {
    const siteUrl = process.env.URL || 'https://ciudanosweb.netlify.app';
    return {
      statusCode: 302,
      headers: {
        'Location': `${siteUrl}/#/article/${articleId}`
      }
    };
  }

  if (!supabase) {
    return {
      statusCode: 500,
      body: 'Supabase not configured'
    };
  }

  // Obtener la URL base del sitio
  const siteUrl = process.env.URL || 'https://ciudadanos-web.com';

  try {
    // Obtener el artículo de Supabase
    const { data: article, error } = await supabase
      .from('articles')
      .select('id, title, excerpt, subtitle, content, image_url, published_at, created_at')
      .eq('id', articleId)
      .maybeSingle();

    if (error) {
      console.error('Supabase error:', error);
      return {
        statusCode: 500,
        body: 'Error fetching article'
      };
    }

    if (!article) {
      return {
        statusCode: 404,
        body: 'Article not found'
      };
    }

    const shareUrl = `${siteUrl}/article/${article.id}`; // URL canónica sin hash
    
    // Usar la imagen original del artículo para previews
    let imageUrl = article.image_url;
    
    // Si no hay imagen del artículo, usar imagen por defecto personalizable
    if (!imageUrl) {
      imageUrl = `${siteUrl}/default-og-image.jpg`;
    }
    
    // Asegurar que sea URL absoluta
    if (imageUrl && !imageUrl.startsWith('http') && imageUrl !== `${siteUrl}/default-og-image.jpg`) {
      imageUrl = `https://wmuunmfwdqifpbbucnmz.supabase.co/storage/v1/object/public/article-images/imagenes/${imageUrl}`;
    }
    
    console.log('Article ID:', article.id, 'Image URL from DB:', article.image_url, 'Final image URL:', imageUrl);
    
    if (!article.image_url) {
      console.log('Article has no image_url, using default image');
    }

    const title = article.title || 'Ciudadanos Digital';
    const description = truncateText(
      stripHtml(article.excerpt || article.subtitle || article.content || article.title || '')
    );
    const publishedTime = article.published_at || article.created_at || new Date().toISOString();

    // Generar HTML completo con meta tags dinámicos
    const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>${escapeHtml(title)} - Ciudadanos Digital</title>
    <meta name="description" content="${escapeHtml(description)}" />
    
    <!-- Open Graph / Facebook -->
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="Ciudadanos Digital" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:image" content="${escapeHtml(imageUrl)}" />
    <meta property="og:image:secure_url" content="${escapeHtml(imageUrl)}" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escapeHtml(title)}" />
    <meta property="og:url" content="${escapeHtml(shareUrl)}" />
    <meta property="article:published_time" content="${escapeHtml(publishedTime)}" />
    <meta property="article:author" content="Ciudadanos Digital" />
    
    <!-- Twitter -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:site" content="@CiudadanosDigital" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />
    <meta name="twitter:image:alt" content="${escapeHtml(title)}" />
    
    <link rel="canonical" href="${escapeHtml(shareUrl)}" />
  </head>
  <body>
    <noscript>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(description)}</p>
      ${imageUrl ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(title)}" style="max-width: 100%;" />` : ''}
      <p><a href="/#/article/${articleId}">Ver artículo completo</a></p>
    </noscript>
    <script>
      // Redireccionar para usuarios humanos
      setTimeout(function() {
        window.location.href = '/#/article/${articleId}';
      }, 100);
    </script>
  </body>
</html>`;

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, s-maxage=3600',
      },
      body: html
    };
  } catch (err) {
    console.error('Unexpected error:', err);
    return {
      statusCode: 500,
      body: 'Internal server error'
    };
  }
}
