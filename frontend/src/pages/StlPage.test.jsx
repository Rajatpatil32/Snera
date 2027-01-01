import React from 'react';
import {fireEvent,render,screen} from '@testing-library/react';
import {HelmetProvider} from 'react-helmet-async';
import {MemoryRouter,Routes,Route} from 'react-router-dom';
import StlPage from './StlPage';
import stl from '../data/stl.json';
import API from '../utils/api';
import {trackGrowth} from '../utils/growth';

jest.mock('../utils/api',()=>({get:jest.fn(async()=>({data:{available:false,price:250,licence:null}})),post:jest.fn()}));
jest.mock('../utils/growth',()=>({trackGrowth:jest.fn()}));
const pages=[stl,...stl.guides];
function setup(path,state){
  render(<HelmetProvider><MemoryRouter initialEntries={[{pathname:path,state}]} future={{v7_startTransition:true,v7_relativeSplatPath:true}}>
    <Routes>{pages.map(page=><Route key={page.path} path={page.path} element={<StlPage/>}/>)}</Routes>
  </MemoryRouter></HelmetProvider>);
}
const brief=()=>screen.getByLabelText(/Describe your idea/);
test.each(pages)('$path keeps the editable draft and only prepares a WhatsApp link',page=>{
  setup(page.path,{product:'example-item'});
  const draft=page.examples[0][2];
  expect(screen.getByRole('heading',{level:1})).toHaveTextContent(page.h1);
  const use=screen.getAllByRole('button',{name:/Use this example/})[0];
  fireEvent.click(use);
  fireEvent.click(use);
  const combined='https://snera.in/product/example-item\n'+draft;
  expect(brief()).toHaveValue(combined);
  expect(brief()).toHaveFocus();
  const url=new URL(screen.getByRole('link',{name:/Open this brief/}).href);
  expect(url.pathname).toBe('/919407104122');
  expect(url.searchParams.get('text')).toBe(page.message+'\n'+combined);
  expect(API.post).not.toHaveBeenCalled();
  expect(trackGrowth).not.toHaveBeenCalled();
});
test('switching guides preserves the edited draft without copying it into the URL or truncating it',async()=>{
  setup(stl.path);
  const value='A'.repeat(790);
  fireEvent.change(brief(),{target:{value}});
  const next=screen.getByRole('link',{name:stl.guides[0].label});
  expect(next.getAttribute('href')).toBe(stl.guides[0].path);
  fireEvent.click(next);
  await screen.findByText(stl.guides[0].h1);
  fireEvent.click(screen.getAllByRole('button',{name:/Use this example/})[0]);
  expect(screen.getByRole('alert')).toHaveTextContent('800 characters');
  expect(brief()).toHaveValue(value);
});
test('the email alternative keeps the guide and draft available after a failed delivery',async()=>{
  setup(stl.guides[1].path);
  API.post.mockRejectedValueOnce(new Error('unavailable'));
  fireEvent.change(brief(),{target:{value:'Two 4 mm holes'}});
  fireEvent.change(screen.getByLabelText('Your name'),{target:{value:'Example'}});
  fireEvent.change(screen.getByLabelText('Reply email'),{target:{value:'sample@example.test'}});
  fireEvent.submit(screen.getByRole('button',{name:'Send STL enquiry'}).form);
  await screen.findByText(/couldn’t confirm delivery/);
  expect(brief()).toHaveValue('Two 4 mm holes');
  expect(API.post.mock.calls[0][1]).toMatchObject({page:stl.guides[1].path,source:'contact',
    interest:'STL file request · '+stl.guides[1].label,message:stl.guides[1].message+'\nTwo 4 mm holes'});
  expect(trackGrowth).toHaveBeenCalledWith('enquiry_failed');
});

test('STL quote and model enquiry target the standard SNERA support number',()=>{
  setup(stl.path);
  fireEvent.click(screen.getByRole('button',{name:'Mini book'}));
  for (const name of [/Get an STL quote on WhatsApp/,/Enquire about the Hanuman Chalisa STL/]) {
    const url=new URL(screen.getByRole('link',{name}).href);
    expect(url.origin).toBe('https://wa.me');
    expect(url.pathname).toBe('/919407104122');
  }
  expect(screen.getByText(/No payment or account is needed to enquire/)).toBeInTheDocument();
});

test('WhatsApp quote is available without entering a name, email or design details',()=>{
  setup(stl.path);
  expect(brief()).toHaveValue('');
  expect(screen.getByLabelText('Your name')).toHaveValue('');
  expect(screen.getByLabelText('Reply email')).toHaveValue('');
  const link=screen.getByRole('link',{name:/Get an STL quote on WhatsApp/});
  const url=new URL(link.href);
  expect(url.pathname).toBe('/919407104122');
  expect(url.searchParams.get('text')).toBe(stl.message);
  expect(link.closest('form')).toBeNull();
  expect(API.post).not.toHaveBeenCalled();
});

test('the free fit-test STL needs no registration or payment',()=>{
  setup(stl.path);
  const link=screen.getByRole('link',{name:/Download free STL/});
  expect(link.getAttribute('href')).toBe('/downloads/snera-5mm-fit-test.stl');
  expect(link).toHaveAttribute('download');
  expect(link.closest('form')).toBeNull();
  expect(new URL(screen.getByRole('link',{name:/Discuss business orders on WhatsApp/}).href).pathname).toBe('/919407104122');
});

test('both real demos are optional, have preview images and play one at a time',()=>{
  setup(stl.path);
  fireEvent.click(screen.getByText('Watch 3D printing demos'));
  const book=screen.getByLabelText('Hanuman Chalisa mini book keychain demonstration');
  const printer=screen.getByLabelText('A 3D printer laying down filament');
  for (const clip of [book,printer]) {
    expect(clip).toHaveAttribute('preload','none');
    expect(clip).toHaveAttribute('controls');
    expect(clip).not.toHaveAttribute('autoplay');
    expect(clip.poster).toMatch(/\.jpg$/);
    expect(clip.src).toMatch(/\.mp4$/);
  }
  book.pause=jest.fn();
  fireEvent.play(book);
  fireEvent.play(printer);
  expect(book.pause).toHaveBeenCalledTimes(1);
  fireEvent.error(printer);
  expect(screen.getByRole('link',{name:'Open video separately'}).href).toBe(printer.src);
});

test('the catalogue offers the digital ZIP independently of the physical product and the custom quote',async()=>{
  API.get.mockResolvedValueOnce({data:{available:true,price:250,licence:'personal'}});
  setup(stl.path);
  fireEvent.click(screen.getByRole('button',{name:'Mini book'}));
  const buy=await screen.findByRole('button',{name:'Buy STL kit · ₹250'});
  const kit=screen.getByRole('article',{name:'Hanuman Chalisa mini book STL · ₹250'});
  expect(kit).toHaveAttribute('id','chalisa');
  expect(kit).toContainElement(buy);
  expect(kit).toHaveTextContent('six printable Hindi inserts');
  expect(kit).toHaveTextContent('Check the fit on your printer before printing the whole book');
  expect(kit).toHaveTextContent('Personal licence');
  expect(kit).toHaveTextContent('Selling prints requires separate permission');
  expect(screen.getByRole('button',{name:'Mini book'})).toHaveAttribute('aria-pressed','true');
  expect(document.getElementById('quote')).toContainElement(brief());
  expect(screen.getByRole('link',{name:'File list, print settings and licence'})).toHaveAttribute('href','/stl-files/hanuman-chalisa-mini-book');
  expect(screen.getByRole('link',{name:'Shop the printed keychain'})).toHaveAttribute('href','/product/3d-printed-hanuman-chalisa-mini-book-keychain');
  expect(buy.closest('form')).toBeNull();
  expect(buy).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox',{name:/I agree to the licence/}));
  expect(buy).toBeEnabled();
  expect(API.post).not.toHaveBeenCalled();
});

test('the digital order button stays hidden while the kit is unavailable',async()=>{
  API.get.mockResolvedValueOnce({data:{available:false,price:250,licence:null}});
  setup(stl.path);
  fireEvent.click(screen.getByRole('button',{name:'Mini book'}));
  await screen.findByText(/Online purchase is currently unavailable/);
  expect(screen.queryByRole('button',{name:/Buy STL kit/})).toBeNull();
  expect(screen.getByRole('link',{name:/Enquire about the Hanuman Chalisa STL/})).toBeInTheDocument();
  expect(screen.getByRole('link',{name:/Download free STL/})).toHaveAttribute('download');
  expect(API.post).not.toHaveBeenCalled();
});

test('custom design comes before browsing and the model previews keep a single editable WhatsApp brief',async()=>{
  setup(stl.path);
  await screen.findByText(/Online purchase is currently unavailable/);
  const quote=screen.getByRole('link',{name:/Get an STL quote on WhatsApp/});
  const browse=screen.getByRole('link',{name:/Browse STL files/});
  expect(quote.compareDocumentPosition(browse) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(browse).toHaveAttribute('href','#catalogue');
  expect(document.getElementById('catalogue')).toBeInTheDocument();
  expect(screen.getByText(stl.tagline)).toBeVisible();
  const design='Cable clip for a 22 mm desk with 3 leads';
  fireEvent.change(brief(),{target:{value:design}});
  for(const project of stl.projects) {
    const button=screen.getByRole('button',{name:project.name});
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed','true');
    expect(screen.getByAltText(project.alt)).toHaveAttribute('src',project.src);
    expect(screen.getByText(project.idea)).toHaveAttribute('href',project.path);
    expect(new URL(quote.href).searchParams.get('text')).toBe(stl.message+'\n'+design);
    expect(screen.getByRole('link',{name:/Open this brief/})).toHaveAttribute('href',quote.href);
  }
  expect(API.post).not.toHaveBeenCalled();
});

test('the studio exposes all four product URLs and opens just the chosen preview',async()=>{
  setup(stl.path);
  await screen.findByText(/Online purchase is currently unavailable/);
  const panel=document.getElementById('studio-preview');
  expect(panel).not.toBeVisible();
  const cards=document.querySelectorAll('#catalogue .studio-title');
  expect(Array.from(cards,a=>a.getAttribute('href'))).toEqual([
    ...stl.projects.map(project=>project.path),'/stl-files/hanuman-chalisa-photo-cube'
  ]);
  const cube=screen.getByRole('button',{name:'Photo cube'});
  fireEvent.click(cube);
  expect(panel).toBeVisible();
  expect(screen.getByRole('link',{name:/Get V3 STL/})).toHaveAttribute('href',cards[3].getAttribute('href'));
  expect(document.getElementById('chalisa')).not.toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Close model details'}));
  expect(panel).not.toBeVisible();
  expect(cube).toHaveFocus();
});

test('more answers stay available without expanding the whole page on first visit',()=>{
  setup(stl.path);
  expect(document.querySelectorAll('.stl-faq details:not([hidden])')).toHaveLength(5);
  fireEvent.click(screen.getByRole('button',{name:/Show all .* questions/}));
  expect(document.querySelectorAll('.stl-faq details:not([hidden])')).toHaveLength(stl.questions.length);
});

test('all everyday concepts are reachable in the combined catalogue and searchable by buyer intent',()=>{
  setup(stl.path);
  expect(screen.getByText('49 designs found')).toBeVisible();
  const input=screen.getByRole('searchbox',{name:'Find your next 3D print'});
  fireEvent.change(input,{target:{value:'milk packet holder STL'}});
  expect(screen.getByText('1 designs found')).toBeVisible();
  const card=screen.getByRole('link',{name:'Milk Packet Holder with Handle STL'});
  expect(card.getAttribute('href')).toMatch(/^\/stl-files\//);
  const demo=screen.getByRole('button',{name:'How it works: Milk Packet Holder with Handle'});
  fireEvent.click(demo);
  expect(screen.getByAltText(/Milk Packet Holder with Handle concept demo/)).toHaveAttribute('src','/daily-use/03-demo.gif');
  fireEvent.change(input,{target:{value:''}});
  fireEvent.click(screen.getByRole('button',{name:'Ready downloads'}));
  expect(screen.getByText('4 designs found')).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'All',exact:true}));
  for(let i=0;i<4;i++){const more=screen.queryByRole('button',{name:/Show more designs/});if(more)fireEvent.click(more);}
  expect(document.querySelectorAll('#catalogue .studio-concept')).toHaveLength(45);
});
