import React from 'react';
import {render,screen,within} from '@testing-library/react';
import {InvitationGallery} from './InvitationFeature';
import {trackGrowth} from '../utils/growth';

jest.mock('../utils/growth',()=>({trackGrowth:jest.fn()}));
const previous=global.fetch;
afterEach(()=>{if(previous)global.fetch=previous;else delete global.fetch;});
const templates=[
  {id:'wedding',name:'Spring & Bloom',category:'Wedding',language:'Hindi',pricePaise:14900,duration:36},
  {id:'birth',name:'Birthday',category:'Birthday',language:'English'},
  {id:'retired',name:'Inactive',category:'Wedding',language:'English',pricePaise:100,active:false}
];
function gallery(config){
  global.fetch=jest.fn(async url=>({ok:true,json:async()=>url.endsWith('/templates')?{templates}:config}));
  render(<InvitationGallery/>);
}
test('only active designs set the minimum and prepare the right WhatsApp link beside each preview',async()=>{
  gallery({singlePricePaise:21900,checkoutEnabled:true});
  await screen.findByText(/downloads start at ₹149/);
  expect(screen.getByText('₹219 · HD MP4')).toBeInTheDocument();
  expect(screen.queryByText('Inactive')).toBeNull();
  expect(screen.getByText('Wedding · Hindi · 36s')).toBeInTheDocument();
  for(const t of templates.slice(0,2)){
    const card=within(screen.getByText(t.name).closest('article'));
    const path='/invitations/create-'+t.id+'.html';
    expect(card.getByRole('link',{name:/Preview free/})).toHaveAttribute('href',path);
    const draft=new URL(card.getByRole('link',{name:/Ask on WhatsApp/}).href);
    expect(draft.pathname).toBe('/919407104122');
    expect(draft.searchParams.get('text')).toContain(t.name);
    expect(draft.searchParams.get('text')).toContain('https://snera.in'+path);
  }
  expect(trackGrowth).not.toHaveBeenCalled();
});
test.each([
  [{checkoutEnabled:false,singlePricePaise:21900}, /Checkout is currently unavailable/],
  [null,/check its HD MP4 price and availability/]
])('a preview remains available without quoting an unconfirmed amount',async(config,copy)=>{
  gallery(config);
  await screen.findByText('2 available');
  expect(screen.getByText(copy)).toBeInTheDocument();
  expect(screen.getByRole('region',{name:'Video designs'})).not.toHaveTextContent('₹');
});
