import { hosted, largeDemo } from './api'
import { ArrowRight, ArrowUpRight, BookOpen, GitBranch } from 'lucide-react'
export default function About({ search }: { search: (q: string) => void }) {
  return (
    <div className="about">
      <section className="panorama">
        <h1>About Seek</h1>
      </section>
      <div className="story">
        <section>
          <h2>A search engine for connected notes</h2>
          <p>
            We built Seek to answer two questions when studying. Which note
            should I read first? And how does it connect to the rest of my
            library?
          </p>
          <p>
            Seek remembers where each word appears and follows references
            between documents.{' '}
            {hosted
              ? 'This read-only demo has two libraries with 12 study notes and 100,000 generated field records. You can import and edit documents in the local version.'
              : 'Import a paper or write a note from the admin page. Your library stays on the computer running Seek.'}
          </p>
          <button
            className="textAction"
            onClick={() =>
              search(largeDemo ? 'forest AND winter' : 'graph AND queue')
            }
          >
            Try a search for{' '}
            {largeDemo ? 'forest AND winter' : 'graph AND queue'}{' '}
            <ArrowRight size={16} />
          </button>
        </section>
        <section>
          <h2>How a search works</h2>
          <h3>Find the words</h3>
          <p>
            A prefix tree suggests words as you type. An inverted index points
            straight to the notes containing each term.
          </p>
          <h3>Order the results</h3>
          <p>
            Matches in titles and uncommon words carry extra weight. PageRank
            gives more influence to notes cited by other important notes. A max
            heap returns the strongest matches first.
          </p>
          <h3>Follow the links</h3>
          <p>
            Choose two notes in the link graph. Breadth-first search finds the
            fewest links you need to follow to reach the second note.
          </p>
        </section>
        <section>
          <h2>Our team</h2>
          <p>
            We’re Faizan Muhammad and Hassan Malik, Group 36 in Section B. Seek
            is our Data Structures and Algorithms semester project.
          </p>
          <div className="people">
            <div>
              <h3>Faizan Muhammad</h3>
              <p>BSCS25040</p>
              <a
                className="outLink"
                aria-label="Faizan Muhammad on GitHub"
                href="https://github.com/thefaizanmuhammad"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub profile <ArrowUpRight size={15} />
              </a>
            </div>
            <div>
              <h3>Hassan Malik</h3>
              <p>BSCS25133</p>
              <a
                className="outLink"
                aria-label="Hassan Malik on GitHub"
                href="https://github.com/bscs25133-HassanMalik"
                target="_blank"
                rel="noopener noreferrer"
              >
                GitHub profile <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
        </section>
        <section>
          <h2>Explore the project</h2>
          <div className="projectLinks">
            <a
              href="https://github.com/thefaizanmuhammad/dsa-2026-seek-coursework"
              target="_blank"
              rel="noopener noreferrer"
            >
              <GitBranch size={21} />
              <span>
                Source code<small>GitHub repository</small>
              </span>
              <ArrowUpRight size={18} />
            </a>
            <a
              href="https://faizanmuhammad.vercel.app/coursework/dsa-2026-seek-coursework"
              target="_blank"
              rel="noopener noreferrer"
            >
              <BookOpen size={21} />
              <span>
                Coursework overview<small>Faizan’s portfolio</small>
              </span>
              <ArrowUpRight size={18} />
            </a>
          </div>
        </section>
      </div>
    </div>
  )
}
