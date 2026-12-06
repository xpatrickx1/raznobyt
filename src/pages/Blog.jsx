import ArticleList from './ArticleList';

// Блог: /blog/, /blog/page/N/ (SEO-ТЗ blog-news). Шаблонні записи 2024 р. прибрано.
export default function Blog(props) {
    return <ArticleList section="blog" {...props} />;
}
