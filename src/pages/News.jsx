import ArticleList from './ArticleList';

// Новини: /news/, /news/page/N/ (SEO-ТЗ blog-news). Шаблонні записи 2024 р. прибрано.
export default function News(props) {
    return <ArticleList section="news" {...props} />;
}
