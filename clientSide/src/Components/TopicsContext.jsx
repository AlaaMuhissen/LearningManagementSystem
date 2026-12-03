import API_URL from '../config/api.js';
import apiFetch from '../config/apiFetch.js';
import { createContext, useContext, useState, useEffect } from 'react';

const TopicsContext = createContext();

export const TopicsProvider = ({ children }) => {
  const [topics, setTopics] = useState([]);
  const [syllabusId, setSyllabusId] = useState(null);
  const [language, setLanguage] = useState(null);
 

  useEffect(() => {
    if (syllabusId && language) {
      const encodedSyllabusId = encodeURIComponent(syllabusId);
      const encodedLanguage = encodeURIComponent(language);
      apiFetch(`${API_URL}/api/topics/getTopicsAndLevelsBasedOnLanguage/${encodedSyllabusId}/${encodedLanguage}`)
        .then(res => res.json())
        .then(data => {
          setTopics(data);
        })
        .catch(error => {
          console.error('Error during fetching topics:', error);
        });
    }
  }, [syllabusId, language ]);

  return (
    <TopicsContext.Provider value={{ topics, setSyllabusId, setLanguage  }}>
      {children}
    </TopicsContext.Provider>
  );
};

export const useTopics = (syllabusId, language) => {
  const { topics, setSyllabusId, setLanguage ,setTopicName } = useContext(TopicsContext);
  
  // Only pages that know the syllabus and language set them; a card calling
  // useTopics() with no arguments must not clear what its page set.
  useEffect(() => {
    if (syllabusId === undefined || language === undefined) return;
    setSyllabusId(syllabusId);
    setLanguage(language);

  }, [setSyllabusId, setLanguage, syllabusId, language ,setTopicName ]);

  return topics;
};