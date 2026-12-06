// Опубліковані статті й новини для React (дані — src/data/articles.json, див. src/lib/articles.js)
import raw from './articles.json';
import { prepareArticles } from '../lib/articles.js';

export const ARTICLES = prepareArticles(raw);
